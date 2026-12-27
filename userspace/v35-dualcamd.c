#define _GNU_SOURCE
#include <stdio.h>
#include <jpeglib.h>
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <linux/videodev2.h>
#include <math.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <pthread.h>
#include <signal.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>

#define NUM_BUFS 4
#define PORT     8080

static volatile int g_running = 1;
static uint8_t g_gamma_lut[1024];

typedef struct {
    const char *name;
    const char *vfe_name;      /* "msm_vfe0_video0" or "msm_vfe1_video0" */
    const char *subdev_match;  /* "hi846" or "imx351" */
    int width, height, stride;
    int out_w, out_h;
    uint32_t pixfmt;
    int is_rggb;               /* 0 = GBRG (hi846), 1 = RGGB (imx351) */

    char video_path[64];
    char subdev_path[64];

    pthread_mutex_t lock;
    pthread_cond_t  cond;
    uint8_t *jpeg_buf;
    size_t   jpeg_len;
    uint64_t frame_seq;
    double   fps;
    double   mean_luma;

    int exposure, max_exp;
    int gain, max_gain;
    int dgain;
    int test_pattern;
    int auto_exp;
    int quality;

    uint8_t  *rgb;
    uint16_t *lin;
    struct { void *start; size_t length; } bufs[NUM_BUFS];
} cam_t;

static cam_t g_front = {
    .name = "front",
    .vfe_name = "msm_vfe0_video0",
    .subdev_match = "hi846",
    .width = 1632, .height = 1224, .stride = 2048,
    .out_w = 816,  .out_h = 612,
    .pixfmt = V4L2_PIX_FMT_SGBRG10P,
    .is_rggb = 0,
    .exposure = 2200, .max_exp = 2500,
    .gain = 160, .max_gain = 240,
    .dgain = 1536,
    .test_pattern = 0, .auto_exp = 1, .quality = 60,
    .lock = PTHREAD_MUTEX_INITIALIZER,
    .cond = PTHREAD_COND_INITIALIZER,
};

static cam_t g_rear = {
    .name = "rear",
    .vfe_name = "msm_vfe1_video0",
    .subdev_match = "imx351",
    .width = 2328, .height = 1744, .stride = 2912,
    .out_w = 1164, .out_h = 872,
    .pixfmt = V4L2_PIX_FMT_SRGGB10P,
    .is_rggb = 1,
    .exposure = 2700, .max_exp = 2760,
    .gain = 256, .max_gain = 480,
    .dgain = 256,
    .test_pattern = 0, .auto_exp = 1, .quality = 60,
    .lock = PTHREAD_MUTEX_INITIALIZER,
    .cond = PTHREAD_COND_INITIALIZER,
};

static void init_gamma_lut(void) {
    for (int i = 0; i < 1024; i++) {
        double v = (i - 64.0) / (1023.0 - 64.0);
        if (v < 0.0) v = 0.0;
        if (v > 1.0) v = 1.0;
        int out = (int)(pow(v, 1.0 / 2.2) * 255.0 + 0.5);
        g_gamma_lut[i] = (uint8_t)(out > 255 ? 255 : out);
    }
}

static double now_sec(void) {
    struct timeval tv;
    gettimeofday(&tv, NULL);
    return (double)tv.tv_sec + (double)tv.tv_usec * 1e-6;
}

static int read_int_file(const char *path, int fallback) {
    FILE *f = fopen(path, "r");
    if (!f) return fallback;
    int v = fallback;
    if (fscanf(f, "%d", &v) != 1) v = fallback;
    fclose(f);
    return v;
}

static int resolve_v4l_dev(const char *prefix, const char *needle, char *out, size_t out_sz) {
    for (int i = 0; i < 32; i++) {
        char p[128], name[128];
        snprintf(p, sizeof(p), "/sys/class/video4linux/%s%d/name", prefix, i);
        FILE *f = fopen(p, "r");
        if (!f) continue;
        if (fgets(name, sizeof(name), f)) {
            if (strstr(name, needle)) {
                fclose(f);
                snprintf(out, out_sz, "/dev/%s%d", prefix, i);
                return 0;
            }
        }
        fclose(f);
    }
    return -1;
}

static void set_sensor_ctrl(cam_t *c, uint32_t id, int32_t val) {
    if (!c->subdev_path[0]) return;
    int fd = open(c->subdev_path, O_RDWR);
    if (fd < 0) return;
    struct v4l2_control ctrl;
    memset(&ctrl, 0, sizeof(ctrl));
    ctrl.id = id;
    ctrl.value = val;
    ioctl(fd, VIDIOC_S_CTRL, &ctrl);
    close(fd);
}

static void apply_ctrls(cam_t *c) {
    set_sensor_ctrl(c, V4L2_CID_ANALOGUE_GAIN, c->gain);
    set_sensor_ctrl(c, V4L2_CID_EXPOSURE, c->exposure);
    set_sensor_ctrl(c, V4L2_CID_TEST_PATTERN, c->test_pattern);
    if (!c->is_rggb) {
        set_sensor_ctrl(c, 0x009f0905 /* V4L2_CID_DIGITAL_GAIN */, c->dgain);
    }
}

static void setup_dual_pipeline(void) {
    int rc;
    rc = system("media-ctl -d /dev/media0 -r"); (void)rc;
    /* Front Hi-846: csiphy2 -> csid0 -> vfe0_rdi0 -> msm_vfe0_video0 */
    rc = system("media-ctl -d /dev/media0 -l '\"msm_csiphy2\":1->\"msm_csid0\":0[1]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -l '\"msm_csid0\":1->\"msm_vfe0_rdi0\":0[1]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"hi846 0-0020\":0[fmt:SGBRG10_1X10/1632x1224 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_csiphy2\":0[fmt:SGBRG10_1X10/1632x1224 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_csiphy2\":1[fmt:SGBRG10_1X10/1632x1224 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_csid0\":0[fmt:SGBRG10_1X10/1632x1224 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_csid0\":1[fmt:SGBRG10_1X10/1632x1224 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_vfe0_rdi0\":0[fmt:SGBRG10_1X10/1632x1224 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_vfe0_rdi0\":1[fmt:SGBRG10_1X10/1632x1224 field:none]'"); (void)rc;

    /* Rear IMX351: csiphy0 -> csid1 -> vfe1_rdi0 -> msm_vfe1_video0 */
    rc = system("media-ctl -d /dev/media0 -l '\"msm_csiphy0\":1->\"msm_csid1\":0[1]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -l '\"msm_csid1\":1->\"msm_vfe1_rdi0\":0[1]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"imx351 16-0010\":0[fmt:SRGGB10_1X10/2328x1744 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_csiphy0\":0[fmt:SRGGB10_1X10/2328x1744 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_csiphy0\":1[fmt:SRGGB10_1X10/2328x1744 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_csid1\":0[fmt:SRGGB10_1X10/2328x1744 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_csid1\":1[fmt:SRGGB10_1X10/2328x1744 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_vfe1_rdi0\":0[fmt:SRGGB10_1X10/2328x1744 field:none]'"); (void)rc;
    rc = system("media-ctl -d /dev/media0 -V '\"msm_vfe1_rdi0\":1[fmt:SRGGB10_1X10/2328x1744 field:none]'"); (void)rc;
}

static void encode_frame(cam_t *c, const uint8_t *raw, uint8_t **out_buf, unsigned long *out_len) {
    const int ow = c->out_w, oh = c->out_h, stride = c->stride, w4 = c->width / 4;
    const int n_px = ow * oh;
    uint16_t *lin = c->lin;
    uint8_t  *rgb = c->rgb;
    uint64_t sum_r = 0, sum_g = 0, sum_b = 0;

    for (int y = 0; y < oh; y++) {
        const uint8_t *row0 = raw + (size_t)(y * 2) * stride;
        const uint8_t *row1 = raw + (size_t)(y * 2 + 1) * stride;
        uint16_t *dst = lin + (size_t)y * ow * 3;
        for (int x4 = 0; x4 < w4; x4++) {
            const uint8_t *p0 = row0 + x4 * 5;
            const uint8_t *p1 = row1 + x4 * 5;

            uint16_t a0 = (p0[0] << 2) | (p0[4] & 0x03);
            uint16_t a1 = (p0[1] << 2) | ((p0[4] >> 2) & 0x03);
            uint16_t a2 = (p0[2] << 2) | ((p0[4] >> 4) & 0x03);
            uint16_t a3 = (p0[3] << 2) | ((p0[4] >> 6) & 0x03);

            uint16_t b0 = (p1[0] << 2) | (p1[4] & 0x03);
            uint16_t b1 = (p1[1] << 2) | ((p1[4] >> 2) & 0x03);
            uint16_t b2 = (p1[2] << 2) | ((p1[4] >> 4) & 0x03);
            uint16_t b3 = (p1[3] << 2) | ((p1[4] >> 6) & 0x03);

            uint16_t r_a, g_a, bl_a, r_b, g_b, bl_b;
            if (c->is_rggb) {
                /* R G / G B */
                r_a = a0; g_a = (a1 + b0) >> 1; bl_a = b1;
                r_b = a2; g_b = (a3 + b2) >> 1; bl_b = b3;
            } else {
                /* G B / R G */
                g_a = (a0 + b1) >> 1; bl_a = a1; r_a = b0;
                g_b = (a2 + b3) >> 1; bl_b = a3; r_b = b2;
            }

            int ox = x4 * 2;
            dst[ox * 3 + 0] = r_a;
            dst[ox * 3 + 1] = g_a;
            dst[ox * 3 + 2] = bl_a;
            dst[(ox + 1) * 3 + 0] = r_b;
            dst[(ox + 1) * 3 + 1] = g_b;
            dst[(ox + 1) * 3 + 2] = bl_b;

            sum_r += (r_a > 64 ? r_a - 64 : 0) + (r_b > 64 ? r_b - 64 : 0);
            sum_g += (g_a > 64 ? g_a - 64 : 0) + (g_b > 64 ? g_b - 64 : 0);
            sum_b += (bl_a > 64 ? bl_a - 64 : 0) + (bl_b > 64 ? bl_b - 64 : 0);
        }
    }

    double mr = (double)sum_r / n_px;
    double mg = (double)sum_g / n_px;
    double mb = (double)sum_b / n_px;
    double mean_all = (mr + mg + mb) / 3.0;
    c->mean_luma = mean_all;

    int gr = 256, gg = 256, gb = 256;
    if (!c->test_pattern && mr > 8.0 && mg > 8.0 && mb > 8.0) {
        gr = (int)(mg / mr * 256.0);
        gb = (int)(mg / mb * 256.0);
        if (gr < 180) gr = 180;
        if (gr > 520) gr = 520;
        if (gb < 180) gb = 180;
        if (gb > 520) gb = 520;
    }

    int boost = 256;
    if (!c->test_pattern && mean_all > 4.0 && mean_all < 180.0) {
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
        r = (((r * gr) >> 8) * boost >> 8) + 64;
        g = (((g * gg) >> 8) * boost >> 8) + 64;
        b = (((b * gb) >> 8) * boost >> 8) + 64;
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
    cinfo.image_width = ow;
    cinfo.image_height = oh;
    cinfo.input_components = 3;
    cinfo.in_color_space = JCS_RGB;
    jpeg_set_defaults(&cinfo);
    jpeg_set_quality(&cinfo, c->quality, TRUE);
    jpeg_start_compress(&cinfo, TRUE);
    JSAMPROW row_ptr[1];
    while (cinfo.next_scanline < cinfo.image_height) {
        row_ptr[0] = &rgb[cinfo.next_scanline * ow * 3];
        jpeg_write_scanlines(&cinfo, row_ptr, 1);
    }
    jpeg_finish_compress(&cinfo);
    jpeg_destroy_compress(&cinfo);
}

static void *cam_thread(void *arg) {
    cam_t *c = (cam_t *)arg;
    if (resolve_v4l_dev("video", c->vfe_name, c->video_path, sizeof(c->video_path)) < 0 ||
        resolve_v4l_dev("v4l-subdev", c->subdev_match, c->subdev_path, sizeof(c->subdev_path)) < 0) {
        fprintf(stderr, "[%s] device not found (vfe=%s subdev=%s)\n", c->name, c->vfe_name, c->subdev_match);
        return NULL;
    }

    c->lin = malloc((size_t)c->out_w * c->out_h * 3 * sizeof(uint16_t));
    c->rgb = malloc((size_t)c->out_w * c->out_h * 3);
    if (!c->lin || !c->rgb) return NULL;

    int fd = open(c->video_path, O_RDWR);
    if (fd < 0) {
        perror(c->video_path);
        return NULL;
    }

    struct v4l2_format fmt;
    memset(&fmt, 0, sizeof(fmt));
    fmt.type = V4L2_BUF_TYPE_VIDEO_CAPTURE_MPLANE;
    fmt.fmt.pix_mp.width = c->width;
    fmt.fmt.pix_mp.height = c->height;
    fmt.fmt.pix_mp.pixelformat = c->pixfmt;
    fmt.fmt.pix_mp.num_planes = 1;
    fmt.fmt.pix_mp.field = V4L2_FIELD_NONE;
    if (ioctl(fd, VIDIOC_S_FMT, &fmt) < 0) {
        perror("VIDIOC_S_FMT");
        close(fd);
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
        if (ioctl(fd, VIDIOC_QUERYBUF, &buf) < 0) { close(fd); return NULL; }
        c->bufs[i].length = planes[0].length;
        c->bufs[i].start = mmap(NULL, planes[0].length, PROT_READ | PROT_WRITE, MAP_SHARED, fd, planes[0].m.mem_offset);
        if (c->bufs[i].start == MAP_FAILED) { close(fd); return NULL; }
        if (ioctl(fd, VIDIOC_QBUF, &buf) < 0) { close(fd); return NULL; }
    }

    enum v4l2_buf_type type = V4L2_BUF_TYPE_VIDEO_CAPTURE_MPLANE;
    if (ioctl(fd, VIDIOC_STREAMON, &type) < 0) {
        perror("VIDIOC_STREAMON");
        close(fd);
        return NULL;
    }

    apply_ctrls(c);
    printf("[%s] LIVE on %s (%s): %dx%d -> %dx%d JPEG\n",
           c->name, c->video_path, c->subdev_path, c->width, c->height, c->out_w, c->out_h);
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
            usleep(50000);
            continue;
        }

        uint8_t *jbuf = NULL;
        unsigned long jlen = 0;
        encode_frame(c, (const uint8_t *)c->bufs[buf.index].start, &jbuf, &jlen);
        ioctl(fd, VIDIOC_QBUF, &buf);

        fps_cnt++;
        if (c->auto_exp && !c->test_pattern && (fps_cnt % 15 == 0)) {
            int changed = 0;
            if (c->mean_luma < 80.0 && c->exposure < c->max_exp) {
                c->exposure += 100;
                if (c->exposure > c->max_exp) c->exposure = c->max_exp;
                changed = 1;
            } else if (c->mean_luma < 80.0 && c->gain < c->max_gain) {
                c->gain += 16;
                if (c->gain > c->max_gain) c->gain = c->max_gain;
                changed = 1;
            } else if (c->mean_luma > 320.0 && c->gain > 16) {
                c->gain -= 16;
                if (c->gain < 16) c->gain = 16;
                changed = 1;
            } else if (c->mean_luma > 320.0 && c->exposure > 150) {
                c->exposure -= 120;
                if (c->exposure < 150) c->exposure = 150;
                changed = 1;
            }
            if (changed) {
                set_sensor_ctrl(c, V4L2_CID_ANALOGUE_GAIN, c->gain);
                set_sensor_ctrl(c, V4L2_CID_EXPOSURE, c->exposure);
            }
        }

        if (jbuf && jlen > 0) {
            pthread_mutex_lock(&c->lock);
            free(c->jpeg_buf);
            c->jpeg_buf = jbuf;
            c->jpeg_len = jlen;
            c->frame_seq++;
            pthread_cond_broadcast(&c->cond);
            pthread_mutex_unlock(&c->lock);
        }

        double t = now_sec();
        if (t - last_fps_t >= 1.0) {
            c->fps = (double)fps_cnt / (t - last_fps_t);
            fps_cnt = 0;
            last_fps_t = t;
        }
    }

    ioctl(fd, VIDIOC_STREAMOFF, &type);
    for (int i = 0; i < NUM_BUFS; i++)
        if (c->bufs[i].start && c->bufs[i].start != MAP_FAILED)
            munmap(c->bufs[i].start, c->bufs[i].length);
    close(fd);
    return NULL;
}

static const char *HTML_PAGE =
"<!doctype html><html lang='zh-CN'><head><meta charset='utf-8'>\n"
"<meta name='viewport' content='width=device-width,initial-scale=1'>\n"
"<title>LG V35 前后双摄实时监控</title>\n"
"<style>\n"
"body{margin:0;background:#0d1117;color:#e6edf3;font-family:-apple-system,system-ui,sans-serif;padding:16px;}\n"
"h1{font-size:18px;margin:0 0 14px;text-align:center;display:flex;justify-content:center;align-items:center;gap:8px;}\n"
".dot{width:10px;height:10px;border-radius:50%;background:#3fb950;box-shadow:0 0 8px #3fb950;display:inline-block;}\n"
".grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px;max-width:1400px;margin:0 auto;}\n"
".card{background:#161b22;border:1px solid #30363d;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.4);}\n"
".hdr{padding:10px 14px;font-size:14px;font-weight:600;border-bottom:1px solid #30363d;display:flex;justify-content:space-between;align-items:center;}\n"
".vwrap{background:#000;display:flex;justify-content:center;align-items:center;min-height:220px;}\n"
"img{width:100%;height:auto;display:block;}\n"
".bar{padding:10px 14px;border-top:1px solid #30363d;display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;font-size:12px;color:#8b949e;}\n"
"button,a.btn{background:#21262d;color:#e6edf3;border:1px solid #30363d;border-radius:6px;padding:5px 10px;font-size:12px;cursor:pointer;text-decoration:none;}\n"
"button:hover,a.btn:hover{background:#30363d;}\n"
".top{text-align:center;font-size:13px;color:#8b949e;margin-bottom:12px;}\n"
"</style></head><body>\n"
"<h1><span class='dot'></span>LG V35 前后双摄实时监控 (Hi-846 + IMX351)</h1>\n"
"<div class='top' id='sys'>正在连接...</div>\n"
"<div class='grid'>\n"
"  <div class='card'>\n"
"    <div class='hdr'><span>前置摄像头 (Hi-846)</span><span id='fst'>--</span></div>\n"
"    <div class='vwrap'><img id='fcam' src='/stream/front'></div>\n"
"    <div class='bar'><span>816x612</span><div style='display:flex;gap:6px;'>\n"
"      <a class='btn' href='/snapshot/front.jpg' download='v35-front.jpg'>抓拍</a>\n"
"      <button onclick='toggleBars(\"front\")'>彩条</button>\n"
"      <button onclick='fcam.requestFullscreen()'>全屏</button></div></div>\n"
"  </div>\n"
"  <div class='card'>\n"
"    <div class='hdr'><span>后置主摄 (Sony IMX351)</span><span id='rst'>--</span></div>\n"
"    <div class='vwrap'><img id='rcam' src='/stream/rear'></div>\n"
"    <div class='bar'><span>1164x872</span><div style='display:flex;gap:6px;'>\n"
"      <a class='btn' href='/snapshot/rear.jpg' download='v35-rear.jpg'>抓拍</a>\n"
"      <button onclick='toggleBars(\"rear\")'>彩条</button>\n"
"      <button onclick='rcam.requestFullscreen()'>全屏</button></div></div>\n"
"  </div>\n"
"</div>\n"
"<script>\n"
"const bars={front:0,rear:0};\n"
"function toggleBars(c){ bars[c]=bars[c]?0:2; fetch(`/ctrl?cam=${c}&test_pattern=${bars[c]}`); }\n"
"setInterval(async()=>{\n"
"  try{\n"
"    const s=await (await fetch('/status')).json();\n"
"    sys.textContent=`电量 ${s.battery_pct}% (${(s.voltage_mv/1000).toFixed(2)}V) | 前置 ${s.front.frames} 帧 | 后置 ${s.rear.frames} 帧`;\n"
"    fst.textContent=`${s.front.fps.toFixed(1)} FPS | 亮度 ${Math.round(s.front.luma)}`;\n"
"    rst.textContent=`${s.rear.fps.toFixed(1)} FPS | 亮度 ${Math.round(s.rear.luma)}`;\n"
"  }catch(e){ sys.textContent='连接断开'; }\n"
"},1500);\n"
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

static void serve_snapshot(int cfd, cam_t *c) {
    pthread_mutex_lock(&c->lock);
    uint8_t *copy = NULL;
    size_t clen = c->jpeg_len;
    if (c->jpeg_buf && clen > 0) {
        copy = malloc(clen);
        if (copy) memcpy(copy, c->jpeg_buf, clen);
    }
    pthread_mutex_unlock(&c->lock);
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
}

static void serve_stream(int cfd, cam_t *c) {
    int nodelay = 1;
    setsockopt(cfd, IPPROTO_TCP, TCP_NODELAY, &nodelay, sizeof(nodelay));
    const char *hdr =
        "HTTP/1.1 200 OK\r\n"
        "Cache-Control: no-cache, private\r\n"
        "Pragma: no-cache\r\n"
        "Content-Type: multipart/x-mixed-replace; boundary=frame\r\n\r\n";
    if (send_all(cfd, hdr, strlen(hdr)) < 0) return;
    uint64_t last_seq = 0;
    double last_sent = 0.0;
    while (g_running) {
        pthread_mutex_lock(&c->lock);
        while (g_running && c->frame_seq == last_seq)
            pthread_cond_wait(&c->cond, &c->lock);
        if (!g_running) { pthread_mutex_unlock(&c->lock); break; }
        double tnow = now_sec();
        if (tnow - last_sent < 0.065) { /* ~15 FPS max per client */
            last_seq = c->frame_seq;
            pthread_mutex_unlock(&c->lock);
            continue;
        }
        last_sent = tnow;
        last_seq = c->frame_seq;
        size_t clen = c->jpeg_len;
        uint8_t *copy = NULL;
        if (c->jpeg_buf && clen > 0) {
            copy = malloc(clen);
            if (copy) memcpy(copy, c->jpeg_buf, clen);
        }
        pthread_mutex_unlock(&c->lock);
        if (!copy) continue;
        char part[256];
        int plen = snprintf(part, sizeof(part),
            "--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %zu\r\n\r\n", clen);
        if (send_all(cfd, part, plen) < 0 || send_all(cfd, copy, clen) < 0 || send_all(cfd, "\r\n", 2) < 0) {
            free(copy);
            break;
        }
        free(copy);
    }
}

static void *client_thread(void *arg) {
    int cfd = (int)(intptr_t)arg;
    char req[2048];
    ssize_t n = recv(cfd, req, sizeof(req) - 1, 0);
    if (n <= 0) { close(cfd); return NULL; }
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
            "{\"battery_pct\":%d,\"voltage_mv\":%d,"
            "\"front\":{\"width\":%d,\"height\":%d,\"fps\":%.2f,\"frames\":%llu,\"luma\":%.1f,\"test_pattern\":%d},"
            "\"rear\":{\"width\":%d,\"height\":%d,\"fps\":%.2f,\"frames\":%llu,\"luma\":%.1f,\"test_pattern\":%d}}",
            cap, uv / 1000,
            g_front.out_w, g_front.out_h, g_front.fps, (unsigned long long)g_front.frame_seq, g_front.mean_luma, g_front.test_pattern,
            g_rear.out_w, g_rear.out_h, g_rear.fps, (unsigned long long)g_rear.frame_seq, g_rear.mean_luma, g_rear.test_pattern);
        char hdr[256];
        int hlen = snprintf(hdr, sizeof(hdr),
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-cache\r\nContent-Length: %d\r\nConnection: close\r\n\r\n", blen);
        send_all(cfd, hdr, hlen);
        send_all(cfd, body, blen);
    } else if (strncmp(path, "/ctrl?", 6) == 0) {
        const char *qs = path + 6;
        cam_t *c = strstr(qs, "cam=rear") ? &g_rear : &g_front;
        int v;
        if (parse_param(qs, "exposure", &v) && v >= 6 && v <= c->max_exp) c->exposure = v;
        if (parse_param(qs, "gain", &v) && v >= 0 && v <= c->max_gain) c->gain = v;
        if (parse_param(qs, "auto", &v)) c->auto_exp = v ? 1 : 0;
        if (parse_param(qs, "test_pattern", &v) && v >= 0 && v <= 9) c->test_pattern = v;
        apply_ctrls(c);
        const char *ok = "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok";
        send_all(cfd, ok, strlen(ok));
    } else if (strncmp(path, "/snapshot/rear", 14) == 0) {
        serve_snapshot(cfd, &g_rear);
    } else if (strncmp(path, "/snapshot", 9) == 0) {
        serve_snapshot(cfd, &g_front);
    } else if (strncmp(path, "/stream/rear", 12) == 0) {
        serve_stream(cfd, &g_rear);
    } else if (strncmp(path, "/stream", 7) == 0) {
        serve_stream(cfd, &g_front);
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
    pthread_mutex_lock(&g_front.lock); pthread_cond_broadcast(&g_front.cond); pthread_mutex_unlock(&g_front.lock);
    pthread_mutex_lock(&g_rear.lock);  pthread_cond_broadcast(&g_rear.cond);  pthread_mutex_unlock(&g_rear.lock);
}

int main(void) {
    signal(SIGINT, on_sig);
    signal(SIGTERM, on_sig);
    signal(SIGPIPE, SIG_IGN);

    init_gamma_lut();
    setup_dual_pipeline();

    pthread_t tf, tr;
    pthread_create(&tf, NULL, cam_thread, &g_front);
    pthread_create(&tr, NULL, cam_thread, &g_rear);

    int sfd = socket(AF_INET, SOCK_STREAM, 0);
    if (sfd < 0) { perror("socket"); return 1; }
    int opt = 1;
    setsockopt(sfd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(PORT);
    addr.sin_addr.s_addr = INADDR_ANY;

    if (bind(sfd, (struct sockaddr *)&addr, sizeof(addr)) < 0) { perror("bind"); return 1; }
    if (listen(sfd, 16) < 0) { perror("listen"); return 1; }

    printf("[v35-dualcamd] listening on http://0.0.0.0:%d/\n", PORT);
    fflush(stdout);

    while (g_running) {
        struct sockaddr_in caddr;
        socklen_t clen = sizeof(caddr);
        int cfd = accept(sfd, (struct sockaddr *)&caddr, &clen);
        if (cfd < 0) { if (errno == EINTR) continue; break; }
        pthread_t tid;
        pthread_attr_t attr;
        pthread_attr_init(&attr);
        pthread_attr_setdetachstate(&attr, PTHREAD_CREATE_DETACHED);
        if (pthread_create(&tid, &attr, client_thread, (void *)(intptr_t)cfd) != 0) close(cfd);
        pthread_attr_destroy(&attr);
    }

    close(sfd);
    pthread_join(tf, NULL);
    pthread_join(tr, NULL);
    return 0;
}
