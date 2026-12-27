#define _GNU_SOURCE
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <jpeglib.h>
#include <linux/videodev2.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <pthread.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>

#define WIDTH       1632
#define HEIGHT      1224
#define OUT_W       (WIDTH / 2)   /* 816 - fast clean Bayer demosaic */
#define OUT_H       (HEIGHT / 2)  /* 612 */
#define STRIDE      2048
#define NUM_BUFS    4
#define PORT        8080

#define SUBDEV_PATH "/dev/v4l-subdev19"
#define VIDEO_PATH  "/dev/video0"

static volatile int g_running = 1;

static pthread_mutex_t g_frame_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t  g_frame_cond = PTHREAD_COND_INITIALIZER;
static uint8_t *g_jpeg_buf = NULL;
static size_t   g_jpeg_len = 0;
static uint64_t g_frame_seq = 0;
static double   g_fps = 0.0;

static int g_exposure = 2200;
static int g_gain = 180;
static int g_dgain = 1536;
static int g_test_pattern = 0;
static int g_auto_exp = 1;
static int g_quality = 55;
static double g_mean_luma = 0.0;

static uint8_t g_gamma_lut[1024];

static struct {
    void  *start;
    size_t length;
} g_bufs[NUM_BUFS];

static void init_gamma_lut(void) {
    for (int i = 0; i < 1024; i++) {
        double v = (i - 64.0) / (1023.0 - 64.0);
        if (v < 0.0) v = 0.0;
        if (v > 1.0) v = 1.0;
        /* sRGB-ish gamma 1/2.2 */
        double g = 1.0;
        if (v > 0.0) {
            /* Fast pow approximation using exp/log */
            double x = v;
            /* Newton-like or standard math */
            extern double pow(double, double);
            g = pow(x, 1.0 / 2.2);
        } else {
            g = 0.0;
        }
        int out = (int)(g * 255.0 + 0.5);
        if (out > 255) out = 255;
        g_gamma_lut[i] = (uint8_t)out;
    }
}

static void run_cmd(const char *cmd) {
    int rc = system(cmd);
    (void)rc;
}

static void set_sensor_ctrl(uint32_t id, int32_t val) {
    int fd = open(SUBDEV_PATH, O_RDWR);
    if (fd < 0) return;
    struct v4l2_control c;
    memset(&c, 0, sizeof(c));
    c.id = id;
    c.value = val;
    ioctl(fd, VIDIOC_S_CTRL, &c);
    close(fd);
}

static void apply_sensor_ctrls(void) {
    set_sensor_ctrl(V4L2_CID_ANALOGUE_GAIN, g_gain);
    set_sensor_ctrl(0x009f0905 /* V4L2_CID_DIGITAL_GAIN */, g_dgain);
    set_sensor_ctrl(V4L2_CID_EXPOSURE, g_exposure);
    set_sensor_ctrl(V4L2_CID_TEST_PATTERN, g_test_pattern);
}

static void setup_pipeline(void) {
    run_cmd("media-ctl -d /dev/media0 -r");
    run_cmd("media-ctl -d /dev/media0 -l '\"msm_csiphy2\":1->\"msm_csid0\":0[1]'");
    run_cmd("media-ctl -d /dev/media0 -l '\"msm_csid0\":1->\"msm_vfe0_rdi0\":0[1]'");
    run_cmd("media-ctl -d /dev/media0 -V '\"hi846 0-0020\":0[fmt:SGBRG10_1X10/1632x1224 field:none]'");
    run_cmd("media-ctl -d /dev/media0 -V '\"msm_csiphy2\":0[fmt:SGBRG10_1X10/1632x1224 field:none]'");
    run_cmd("media-ctl -d /dev/media0 -V '\"msm_csiphy2\":1[fmt:SGBRG10_1X10/1632x1224 field:none]'");
    run_cmd("media-ctl -d /dev/media0 -V '\"msm_csid0\":0[fmt:SGBRG10_1X10/1632x1224 field:none]'");
    run_cmd("media-ctl -d /dev/media0 -V '\"msm_csid0\":1[fmt:SGBRG10_1X10/1632x1224 field:none]'");
    run_cmd("media-ctl -d /dev/media0 -V '\"msm_vfe0_rdi0\":0[fmt:SGBRG10_1X10/1632x1224 field:none]'");
}

static int read_int_file(const char *path, int fallback) {
    FILE *f = fopen(path, "r");
    if (!f) return fallback;
    int v = fallback;
    if (fscanf(f, "%d", &v) != 1) v = fallback;
    fclose(f);
    return v;
}

static double now_sec(void) {
    struct timeval tv;
    gettimeofday(&tv, NULL);
    return (double)tv.tv_sec + (double)tv.tv_usec * 1e-6;
}

static void encode_bayer10_to_jpeg(const uint8_t *raw, uint8_t **out_buf, unsigned long *out_len) {
    static uint8_t rgb[OUT_W * OUT_H * 3];

    uint64_t sum_r = 0, sum_g = 0, sum_b = 0;
    const int n_px = OUT_W * OUT_H;

    /* First pass: unpack MIPI RAW10 GBRG into half-res linear RGB + compute stats */
    static uint16_t lin[OUT_W * OUT_H * 3];

    for (int y = 0; y < OUT_H; y++) {
        const uint8_t *row0 = raw + (size_t)(y * 2) * STRIDE;
        const uint8_t *row1 = raw + (size_t)(y * 2 + 1) * STRIDE;
        uint16_t *dst = lin + (size_t)y * OUT_W * 3;

        for (int x4 = 0; x4 < WIDTH / 4; x4++) {
            const uint8_t *p0 = row0 + x4 * 5;
            const uint8_t *p1 = row1 + x4 * 5;

            uint16_t g1_a = (p0[0] << 2) | (p0[4] & 0x03);
            uint16_t b_a  = (p0[1] << 2) | ((p0[4] >> 2) & 0x03);
            uint16_t g1_b = (p0[2] << 2) | ((p0[4] >> 4) & 0x03);
            uint16_t b_b  = (p0[3] << 2) | ((p0[4] >> 6) & 0x03);

            uint16_t r_a  = (p1[0] << 2) | (p1[4] & 0x03);
            uint16_t g2_a = (p1[1] << 2) | ((p1[4] >> 2) & 0x03);
            uint16_t r_b  = (p1[2] << 2) | ((p1[4] >> 4) & 0x03);
            uint16_t g2_b = (p1[3] << 2) | ((p1[4] >> 6) & 0x03);

            uint16_t g_a = (g1_a + g2_a) >> 1;
            uint16_t g_b = (g1_b + g2_b) >> 1;

            int ox = x4 * 2;
            dst[ox * 3 + 0] = r_a;
            dst[ox * 3 + 1] = g_a;
            dst[ox * 3 + 2] = b_a;

            dst[(ox + 1) * 3 + 0] = r_b;
            dst[(ox + 1) * 3 + 1] = g_b;
            dst[(ox + 1) * 3 + 2] = b_b;

            sum_r += (r_a > 64 ? r_a - 64 : 0) + (r_b > 64 ? r_b - 64 : 0);
            sum_g += (g_a > 64 ? g_a - 64 : 0) + (g_b > 64 ? g_b - 64 : 0);
            sum_b += (b_a > 64 ? b_a - 64 : 0) + (b_b > 64 ? b_b - 64 : 0);
        }
    }

    double mr = (double)sum_r / n_px;
    double mg = (double)sum_g / n_px;
    double mb = (double)sum_b / n_px;
    double mean_all = (mr + mg + mb) / 3.0;
    g_mean_luma = mean_all;

    /* Simple gray-world auto white balance (disabled during test pattern) */
    int gr = 256, gg = 256, gb = 256;
    if (!g_test_pattern && mr > 8.0 && mg > 8.0 && mb > 8.0) {
        double target = mg;
        gr = (int)(target / mr * 256.0);
        gb = (int)(target / mb * 256.0);
        if (gr < 180) gr = 180;
        if (gr > 520) gr = 520;
        if (gb < 180) gb = 180;
        if (gb > 520) gb = 520;
    }

    /* Digital stretch if scene is dim */
    int boost = 256;
    if (!g_test_pattern && mean_all > 4.0 && mean_all < 180.0) {
        boost = (int)(220.0 / mean_all * 256.0);
        if (boost < 256) boost = 256;
        if (boost > 1024) boost = 1024;
    }

    for (int i = 0; i < n_px; i++) {
        int r = lin[i * 3 + 0] - 64;
        int g = lin[i * 3 + 1] - 64;
        int b = lin[i * 3 + 2] - 64;
        if (r < 0) r = 0;
        if (g < 0) g = 0;
        if (b < 0) b = 0;

        r = ((r * gr) >> 8);
        g = ((g * gg) >> 8);
        b = ((b * gb) >> 8);

        r = ((r * boost) >> 8) + 64;
        g = ((g * boost) >> 8) + 64;
        b = ((b * boost) >> 8) + 64;

        if (r > 1023) r = 1023;
        if (g > 1023) g = 1023;
        if (b > 1023) b = 1023;

        rgb[i * 3 + 0] = g_gamma_lut[r];
        rgb[i * 3 + 1] = g_gamma_lut[g];
        rgb[i * 3 + 2] = g_gamma_lut[b];
    }

    struct jpeg_compress_struct cinfo;
    struct jpeg_error_mgr jerr;
    cinfo.err = jpeg_std_error(&jerr);
    jpeg_create_compress(&cinfo);

    *out_buf = NULL;
    *out_len = 0;
    jpeg_mem_dest(&cinfo, out_buf, out_len);

    cinfo.image_width = OUT_W;
    cinfo.image_height = OUT_H;
    cinfo.input_components = 3;
    cinfo.in_color_space = JCS_RGB;
    jpeg_set_defaults(&cinfo);
    jpeg_set_quality(&cinfo, g_quality, TRUE);
    jpeg_start_compress(&cinfo, TRUE);

    JSAMPROW row_ptr[1];
    while (cinfo.next_scanline < cinfo.image_height) {
        row_ptr[0] = &rgb[cinfo.next_scanline * OUT_W * 3];
        jpeg_write_scanlines(&cinfo, row_ptr, 1);
    }

    jpeg_finish_compress(&cinfo);
    jpeg_destroy_compress(&cinfo);
}

static void *capture_thread(void *arg) {
    (void)arg;
    setup_pipeline();

    int fd = open(VIDEO_PATH, O_RDWR);
    if (fd < 0) {
        perror("open video0");
        g_running = 0;
        return NULL;
    }

    struct v4l2_format fmt;
    memset(&fmt, 0, sizeof(fmt));
    fmt.type = V4L2_BUF_TYPE_VIDEO_CAPTURE_MPLANE;
    fmt.fmt.pix_mp.width = WIDTH;
    fmt.fmt.pix_mp.height = HEIGHT;
    fmt.fmt.pix_mp.pixelformat = V4L2_PIX_FMT_SGBRG10P;
    fmt.fmt.pix_mp.num_planes = 1;
    fmt.fmt.pix_mp.field = V4L2_FIELD_NONE;
    if (ioctl(fd, VIDIOC_S_FMT, &fmt) < 0) {
        perror("VIDIOC_S_FMT");
        close(fd);
        g_running = 0;
        return NULL;
    }

    struct v4l2_requestbuffers req;
    memset(&req, 0, sizeof(req));
    req.count = NUM_BUFS;
    req.type = V4L2_BUF_TYPE_VIDEO_CAPTURE_MPLANE;
    req.memory = V4L2_MEMORY_MMAP;
    if (ioctl(fd, VIDIOC_REQBUFS, &req) < 0) {
        perror("VIDIOC_REQBUFS");
        close(fd);
        g_running = 0;
        return NULL;
    }

    for (unsigned int i = 0; i < req.count; i++) {
        struct v4l2_plane planes[1];
        struct v4l2_buffer buf;
        memset(&buf, 0, sizeof(buf));
        memset(planes, 0, sizeof(planes));
        buf.type = V4L2_BUF_TYPE_VIDEO_CAPTURE_MPLANE;
        buf.memory = V4L2_MEMORY_MMAP;
        buf.index = i;
        buf.length = 1;
        buf.m.planes = planes;
        if (ioctl(fd, VIDIOC_QUERYBUF, &buf) < 0) {
            perror("VIDIOC_QUERYBUF");
            close(fd);
            g_running = 0;
            return NULL;
        }
        g_bufs[i].length = planes[0].length;
        g_bufs[i].start = mmap(NULL, planes[0].length, PROT_READ | PROT_WRITE, MAP_SHARED, fd, planes[0].m.mem_offset);
        if (g_bufs[i].start == MAP_FAILED) {
            perror("mmap");
            close(fd);
            g_running = 0;
            return NULL;
        }
        if (ioctl(fd, VIDIOC_QBUF, &buf) < 0) {
            perror("VIDIOC_QBUF");
            close(fd);
            g_running = 0;
            return NULL;
        }
    }

    enum v4l2_buf_type type = V4L2_BUF_TYPE_VIDEO_CAPTURE_MPLANE;
    if (ioctl(fd, VIDIOC_STREAMON, &type) < 0) {
        perror("VIDIOC_STREAMON");
        close(fd);
        g_running = 0;
        return NULL;
    }

    apply_sensor_ctrls();
    printf("[v35-camd] streaming started: %dx%d -> %dx%d JPEG\n", WIDTH, HEIGHT, OUT_W, OUT_H);
    fflush(stdout);

    double last_fps_t = now_sec();
    int fps_cnt = 0;

    while (g_running) {
        struct v4l2_plane planes[1];
        struct v4l2_buffer buf;
        memset(&buf, 0, sizeof(buf));
        memset(planes, 0, sizeof(planes));
        buf.type = V4L2_BUF_TYPE_VIDEO_CAPTURE_MPLANE;
        buf.memory = V4L2_MEMORY_MMAP;
        buf.length = 1;
        buf.m.planes = planes;

        if (ioctl(fd, VIDIOC_DQBUF, &buf) < 0) {
            if (errno == EINTR) continue;
            perror("VIDIOC_DQBUF");
            usleep(50000);
            continue;
        }

        uint8_t *jbuf = NULL;
        unsigned long jlen = 0;
        encode_bayer10_to_jpeg((const uint8_t *)g_bufs[buf.index].start, &jbuf, &jlen);

        if (ioctl(fd, VIDIOC_QBUF, &buf) < 0) {
            perror("VIDIOC_QBUF");
        }

        /* Simple gentle auto-exposure every ~15 frames */
        fps_cnt++;
        if (g_auto_exp && !g_test_pattern && (fps_cnt % 15 == 0)) {
            int changed = 0;
            if (g_mean_luma < 80.0 && g_exposure < 2500) {
                g_exposure += 100;
                if (g_exposure > 2500) g_exposure = 2500;
                changed = 1;
            } else if (g_mean_luma < 80.0 && g_gain < 240) {
                g_gain += 8;
                if (g_gain > 240) g_gain = 240;
                changed = 1;
            } else if (g_mean_luma > 320.0 && g_gain > 16) {
                g_gain -= 8;
                if (g_gain < 16) g_gain = 16;
                changed = 1;
            } else if (g_mean_luma > 320.0 && g_exposure > 150) {
                g_exposure -= 120;
                if (g_exposure < 150) g_exposure = 150;
                changed = 1;
            }
            if (changed) {
                set_sensor_ctrl(V4L2_CID_ANALOGUE_GAIN, g_gain);
                set_sensor_ctrl(V4L2_CID_EXPOSURE, g_exposure);
            }
        }

        if (jbuf && jlen > 0) {
            pthread_mutex_lock(&g_frame_lock);
            free(g_jpeg_buf);
            g_jpeg_buf = jbuf;
            g_jpeg_len = jlen;
            g_frame_seq++;
            pthread_cond_broadcast(&g_frame_cond);
            pthread_mutex_unlock(&g_frame_lock);
        }

        double t = now_sec();
        if (t - last_fps_t >= 1.0) {
            g_fps = (double)fps_cnt / (t - last_fps_t);
            fps_cnt = 0;
            last_fps_t = t;
        }
    }

    ioctl(fd, VIDIOC_STREAMOFF, &type);
    for (int i = 0; i < NUM_BUFS; i++) {
        if (g_bufs[i].start && g_bufs[i].start != MAP_FAILED)
            munmap(g_bufs[i].start, g_bufs[i].length);
    }
    close(fd);
    return NULL;
}

static const char *HTML_PAGE =
"<!doctype html>\n"
"<html lang='zh-CN'><head><meta charset='utf-8'>\n"
"<meta name='viewport' content='width=device-width,initial-scale=1'>\n"
"<title>LG V35 家庭监控</title>\n"
"<style>\n"
"body{margin:0;background:#0d1117;color:#e6edf3;font-family:-apple-system,system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;padding:16px;}\n"
"h1{font-size:18px;margin:0 0 12px;display:flex;align-items:center;gap:8px;}\n"
".dot{width:10px;height:10px;border-radius:50%;background:#3fb950;box-shadow:0 0 8px #3fb950;display:inline-block;}\n"
".card{width:100%;max-width:860px;background:#161b22;border:1px solid #30363d;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.4);}\n"
".video-wrap{background:#000;display:flex;justify-content:center;align-items:center;min-height:240px;}\n"
"img#cam{width:100%;height:auto;display:block;}\n"
".bar{display:flex;flex-wrap:wrap;gap:10px;padding:12px 16px;border-top:1px solid #30363d;align-items:center;justify-content:space-between;font-size:13px;}\n"
".stats{color:#8b949e;}\n"
"button,a.btn{background:#21262d;color:#e6edf3;border:1px solid #30363d;border-radius:6px;padding:6px 12px;font-size:13px;cursor:pointer;text-decoration:none;}\n"
"button:hover,a.btn:hover{background:#30363d;}\n"
".ctrls{display:flex;flex-wrap:wrap;gap:16px;padding:10px 16px 14px;border-top:1px solid #30363d;font-size:13px;align-items:center;}\n"
"label{display:flex;align-items:center;gap:6px;color:#c9d1d9;}\n"
"input[type=range]{width:120px;}\n"
"</style></head><body>\n"
"<h1><span class='dot'></span>LG V35 家庭实时监控 (Hi-846)</h1>\n"
"<div class='card'>\n"
"  <div class='video-wrap'><img id='cam' src='/stream' alt='live stream'></div>\n"
"  <div class='bar'>\n"
"    <div class='stats' id='st'>正在连接...</div>\n"
"    <div style='display:flex;gap:8px;'>\n"
"      <a class='btn' href='/snapshot.jpg' download='v35-snap.jpg'>抓拍下载</a>\n"
"      <button onclick='toggleBars()'>彩条测试</button>\n"
"      <button onclick='document.getElementById(\"cam\").requestFullscreen()'>全屏</button>\n"
"    </div>\n"
"  </div>\n"
"  <div class='ctrls'>\n"
"    <label>曝光 <input type='range' id='exp' min='100' max='2500' value='2200' onchange='setCtrl()'><span id='expv'>2200</span></label>\n"
"    <label>增益 <input type='range' id='gain' min='0' max='240' step='8' value='180' onchange='setCtrl()'><span id='gainv'>180</span></label>\n"
"    <label><input type='checkbox' id='ae' checked onchange='setCtrl()'> 自动曝光</label>\n"
"  </div>\n"
"</div>\n"
"<script>\n"
"let bars=0;\n"
"function setCtrl(){\n"
"  const e=exp.value, g=gain.value, a=ae.checked?1:0;\n"
"  expv.textContent=e; gainv.textContent=g;\n"
"  fetch(`/ctrl?exposure=${e}&gain=${g}&auto=${a}&test_pattern=${bars}`);\n"
"}\n"
"function toggleBars(){ bars=bars?0:2; setCtrl(); }\n"
"setInterval(async()=>{\n"
"  try{\n"
"    const r=await fetch('/status'); const s=await r.json();\n"
"    st.textContent=`${s.width}x${s.height} | ${s.fps.toFixed(1)} FPS | 电量 ${s.battery_pct}% (${(s.voltage_mv/1000).toFixed(2)}V) | 亮度 ${Math.round(s.luma)}`;\n"
"  }catch(e){ st.textContent='连接断开，重试中...'; }\n"
"}, 1500);\n"
"</script></body></html>\n";

static int send_all(int fd, const void *buf, size_t len) {
    const uint8_t *p = (const uint8_t *)buf;
    while (len > 0) {
        ssize_t n = send(fd, p, len, MSG_NOSIGNAL);
        if (n <= 0) return -1;
        p += n;
        len -= n;
    }
    return 0;
}

static int parse_param(const char *qs, const char *key, int *out) {
    char pat[64];
    snprintf(pat, sizeof(pat), "%s=", key);
    const char *p = strstr(qs, pat);
    if (!p) return 0;
    *out = atoi(p + strlen(pat));
    return 1;
}

static void *client_thread(void *arg) {
    int cfd = (int)(intptr_t)arg;
    char req[2048];
    ssize_t n = recv(cfd, req, sizeof(req) - 1, 0);
    if (n <= 0) {
        close(cfd);
        return NULL;
    }
    req[n] = '\0';

    char method[16] = {0}, path[512] = {0};
    sscanf(req, "%15s %511s", method, path);

    if (strcmp(path, "/") == 0 || strncmp(path, "/index", 6) == 0) {
        char hdr[256];
        int hlen = snprintf(hdr, sizeof(hdr),
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: %zu\r\nConnection: close\r\n\r\n",
            strlen(HTML_PAGE));
        send_all(cfd, hdr, hlen);
        send_all(cfd, HTML_PAGE, strlen(HTML_PAGE));
    } else if (strncmp(path, "/status", 7) == 0) {
        int cap = read_int_file("/sys/class/power_supply/qcom-battery/capacity", -1);
        int uv  = read_int_file("/sys/class/power_supply/qcom-battery/voltage_now", 0);
        char body[512];
        int blen = snprintf(body, sizeof(body),
            "{\"width\":%d,\"height\":%d,\"fps\":%.2f,\"frames\":%llu,\"battery_pct\":%d,\"voltage_mv\":%d,\"exposure\":%d,\"gain\":%d,\"test_pattern\":%d,\"luma\":%.1f}",
            OUT_W, OUT_H, g_fps, (unsigned long long)g_frame_seq, cap, uv / 1000, g_exposure, g_gain, g_test_pattern, g_mean_luma);
        char hdr[256];
        int hlen = snprintf(hdr, sizeof(hdr),
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-cache\r\nContent-Length: %d\r\nConnection: close\r\n\r\n", blen);
        send_all(cfd, hdr, hlen);
        send_all(cfd, body, blen);
    } else if (strncmp(path, "/ctrl?", 6) == 0) {
        const char *qs = path + 6;
        int v;
        if (parse_param(qs, "exposure", &v) && v >= 6 && v <= 2520) g_exposure = v;
        if (parse_param(qs, "gain", &v) && v >= 0 && v <= 240) g_gain = v;
        if (parse_param(qs, "auto", &v)) g_auto_exp = v ? 1 : 0;
        if (parse_param(qs, "test_pattern", &v) && v >= 0 && v <= 9) g_test_pattern = v;
        apply_sensor_ctrls();
        const char *ok = "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok";
        send_all(cfd, ok, strlen(ok));
    } else if (strncmp(path, "/snapshot.jpg", 13) == 0) {
        pthread_mutex_lock(&g_frame_lock);
        uint8_t *copy = NULL;
        size_t clen = g_jpeg_len;
        if (g_jpeg_buf && clen > 0) {
            copy = malloc(clen);
            if (copy) memcpy(copy, g_jpeg_buf, clen);
        }
        pthread_mutex_unlock(&g_frame_lock);
        if (copy) {
            char hdr[256];
            int hlen = snprintf(hdr, sizeof(hdr),
                "HTTP/1.1 200 OK\r\nContent-Type: image/jpeg\r\nCache-Control: no-cache\r\nContent-Length: %zu\r\nConnection: close\r\n\r\n", clen);
            send_all(cfd, hdr, hlen);
            send_all(cfd, copy, clen);
            free(copy);
        } else {
            const char *e = "HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
            send_all(cfd, e, strlen(e));
        }
    } else if (strncmp(path, "/stream", 7) == 0) {
        int nodelay = 1;
        setsockopt(cfd, IPPROTO_TCP, TCP_NODELAY, &nodelay, sizeof(nodelay));
        const char *hdr =
            "HTTP/1.1 200 OK\r\n"
            "Cache-Control: no-cache, private\r\n"
            "Pragma: no-cache\r\n"
            "Content-Type: multipart/x-mixed-replace; boundary=frame\r\n\r\n";
        if (send_all(cfd, hdr, strlen(hdr)) < 0) {
            close(cfd);
            return NULL;
        }
        uint64_t last_seq = 0;
        double last_sent = 0.0;
        while (g_running) {
            pthread_mutex_lock(&g_frame_lock);
            while (g_running && g_frame_seq == last_seq) {
                pthread_cond_wait(&g_frame_cond, &g_frame_lock);
            }
            if (!g_running) {
                pthread_mutex_unlock(&g_frame_lock);
                break;
            }
            double tnow = now_sec();
            if (tnow - last_sent < 0.065) { /* ~15 FPS max per HTTP client */
                last_seq = g_frame_seq;
                pthread_mutex_unlock(&g_frame_lock);
                continue;
            }
            last_sent = tnow;
            last_seq = g_frame_seq;
            size_t clen = g_jpeg_len;
            uint8_t *copy = NULL;
            if (g_jpeg_buf && clen > 0) {
                copy = malloc(clen);
                if (copy) memcpy(copy, g_jpeg_buf, clen);
            }
            pthread_mutex_unlock(&g_frame_lock);

            if (!copy) continue;
            char part[256];
            int plen = snprintf(part, sizeof(part),
                "--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %zu\r\n\r\n", clen);
            if (send_all(cfd, part, plen) < 0 ||
                send_all(cfd, copy, clen) < 0 ||
                send_all(cfd, "\r\n", 2) < 0) {
                free(copy);
                break;
            }
            free(copy);
        }
    } else {
        const char *e = "HTTP/1.1 404 Not Found\r\nContent-Length: 9\r\nConnection: close\r\n\r\nNot Found";
        send_all(cfd, e, strlen(e));
    }

    close(cfd);
    return NULL;
}

static void on_sig(int s) {
    (void)s;
    g_running = 0;
    pthread_mutex_lock(&g_frame_lock);
    pthread_cond_broadcast(&g_frame_cond);
    pthread_mutex_unlock(&g_frame_lock);
}

int main(void) {
    signal(SIGINT, on_sig);
    signal(SIGTERM, on_sig);
    signal(SIGPIPE, SIG_IGN);

    init_gamma_lut();

    pthread_t cap_tid;
    if (pthread_create(&cap_tid, NULL, capture_thread, NULL) != 0) {
        perror("pthread_create capture");
        return 1;
    }

    int sfd = socket(AF_INET, SOCK_STREAM, 0);
    if (sfd < 0) {
        perror("socket");
        return 1;
    }
    int opt = 1;
    setsockopt(sfd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(PORT);
    addr.sin_addr.s_addr = INADDR_ANY;

    if (bind(sfd, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
        perror("bind");
        return 1;
    }
    if (listen(sfd, 16) < 0) {
        perror("listen");
        return 1;
    }

    printf("[v35-camd] listening on http://0.0.0.0:%d/\n", PORT);
    fflush(stdout);

    while (g_running) {
        struct sockaddr_in caddr;
        socklen_t clen = sizeof(caddr);
        int cfd = accept(sfd, (struct sockaddr *)&caddr, &clen);
        if (cfd < 0) {
            if (errno == EINTR) continue;
            break;
        }
        pthread_t tid;
        pthread_attr_t attr;
        pthread_attr_init(&attr);
        pthread_attr_setdetachstate(&attr, PTHREAD_CREATE_DETACHED);
        if (pthread_create(&tid, &attr, client_thread, (void *)(intptr_t)cfd) != 0) {
            close(cfd);
        }
        pthread_attr_destroy(&attr);
    }

    close(sfd);
    pthread_join(cap_tid, NULL);
    free(g_jpeg_buf);
    return 0;
}
