# LG V35 ThinQ (`lg-judyp`) Mainline Linux Bring-Up

Custom drivers, Device Tree source, userspace daemons, and systemd configuration from bringing up mainline Linux (`postmarketOS` / `Nura edge`, kernel `7.1.0-rc1-sdm845`) on the **LG V35 ThinQ** (`LM-V350NAWM`, Snapdragon 845 / SDM845).

> **Note:** This repository contains **source code and configuration only**. Proprietary firmware blobs (`*.mbn`, `*.bin`, `*.fw`), boot images (`*.img`), and personal backups are intentionally excluded.

## Repository Structure

```text
lg-v35-linux/
├── kernel/
│   ├── dts/
│   │   └── sdm845-lg-judyp.dts         # Device Tree (display, cameras, touch, audio, SLPI)
│   └── drivers/
│       ├── panel-lg-sw43402.c          # Custom P-OLED DSC display panel driver
│       ├── hi846.c                     # Front camera (Hi-846) with mainline bug fixes
│       ├── stmfts.c                    # Touchscreen (STMFTS) with reset + polling workaround
│       └── imx351/                     # Custom rear camera driver (Sony IMX351)
│           ├── imx351.c
│           ├── imx351_regs.h
│           └── imx351_modes.h
└── userspace/
    ├── v35-camd.c                      # Single-camera MJPEG HTTP server
    ├── v35-dualcamd.c                  # Simultaneous dual-camera MJPEG HTTP server
    ├── systemd/
    │   ├── v35-cam.service
    │   ├── v35-buffyboard.service
    │   ├── v35-pose.service
    │   ├── v35-space.service
    │   └── hexagonrpcd-sdsp.service
    ├── opt/                            # On-device Python/Web services (sources only)
    │   ├── v35-pose/                   # IMU fusion & 3D attitude viewer (:8081)
    │   ├── v35-lab/                    # Physical sensors & SSC dashboard (:8082)
    │   ├── v35-space/                  # Visual-inertial stereo mapping (:8083)
    │   ├── v35-body/                   # Peripheral discovery & telemetry
    │   ├── v35-compute/                # Adreno / Vulkan compute pipeline
    │   ├── v35-radio/                  # Local radio (BT/NFC/GPS/LTE) tests
    │   └── v35-tristart/               # Tri-camera switcher scripts
    └── config/
        ├── modules-load-judyp.conf
        ├── wifi-no-rand-mac.conf
        └── 50_v35_cam.nft
```

## Hardware Bring-Up Status

| Subsystem | Status | Notes |
| --- | --- | --- |
| Display (`SW43402` P-OLED DSC) | Working | Custom panel driver `panel-lg-sw43402.c` |
| Front Camera (`Hi-846`) | Working | `1632×1224` `SGBRG10P`, `csiphy2` → `csid0` → `vfe0_rdi0` |
| Rear Camera (`Sony IMX351`) | Working | Custom `imx351.ko` (`2328×1744` & `4656×3492` modes), `cci_i2c0`, `csiphy0` → `csid1` → `vfe1_rdi0` |
| Dual Camera Streaming | Working | `v35-dualcamd` serves both cameras simultaneously at ~30 FPS |
| Wi-Fi (`ath10k_snoc`) | Working | Disable random MAC & powersave (`wifi-no-rand-mac.conf`); `mtu 576` recommended on 2.4 GHz |
| Bluetooth | Working | `hci0` enabled |
| Audio (`WCD934x` / `tavil`) | Working | `card 0 [LGV35]: sdm845 - LG-V35` via SLIMbus + `q6asmdai` |
| GPU & Video Codec | Working | Adreno 630 GPU + Venus hardware codec |
| Battery / Charging | Working | Standard `power_supply` reporting |
| Touchscreen (`stmfts`) | Experimental | `reset-gpios` + 80 Hz polling fallback (`gpio31` IRQ does not fire); paired with `buffyboard` |
| Sensors (`SLPI` / IMU) | Working | `slpi.mbn` + `hexagonrpcd-sdsp` + `v35-pose` (~1005 Hz raw IMU, ~63 Hz SSE, ~3.9 ms lag, `mag` 50 Hz) |

## Key Fixes & Custom Work

### 1. Rear Camera (`Sony IMX351`, `kernel/drivers/imx351/`)
- Written from scratch using register tables extracted from the factory `com.qti.sensormodule.imx351.bin` (`222` init registers plus `2328×1744` and `4656×3492` modes).
- Fixed a `-110` CCI timeout caused by using the front camera's `vreg_l14a_1p88` rail instead of the rear camera's `vreg_lvs1a_1p8` (`pm8998_lvs1`) `vddio-supply`.

### 2. Front Camera (`Hi-846`, `kernel/drivers/hi846.c`)
- Fixed `hi846_set_format` checking the previous `cur_mode` for 4-lane support instead of the target mode.
- Fixed `hi846_set_ctrl` returning positive `1` from `pm_runtime_get_if_in_use()` instead of `0`.

### 3. Touchscreen (`STMFTS`, `kernel/drivers/stmfts.c`)
- Added `reset-gpios = <&tlmm 32 GPIO_ACTIVE_LOW>;` in DTS.
- Added I2C command polling fallback and an 80 Hz `delayed_work` polling loop because the `gpio31` interrupt does not fire.

### 4. Simultaneous Dual-Camera Web Server (`userspace/v35-dualcamd.c`)
- Lightweight native C server using `libjpeg-turbo` (~75 KB binary, ~15 MB RAM).
- Dynamically resolves V4L2 video nodes via `/sys/class/video4linux/*/name`.
- Endpoints on port `8080`:
  - `/` — Dual-camera web viewer
  - `/status` — Camera and server status
  - `/stream/front`, `/stream/rear` — MJPEG streams
  - `/snapshot/front.jpg`, `/snapshot/rear.jpg` — Single JPEG snapshots
  - `/ctrl?cam=front|rear&...` — Exposure/control adjustments

## Deployment Notes

- **Kernel & DTB:** Build against the `linux-sdm845` (`7.1-rc1`) kernel tree, install signed modules, repack `boot.img`, and flash to the active `boot_a` partition (`/dev/sde11`). Always keep a known-good fallback `boot.img` before flashing.
- **Systemd services:** Copy unit files from `userspace/systemd/` to `/etc/systemd/system/` and enable them with `systemctl enable --now`.
- **Firewall:** Copy `userspace/config/50_v35_cam.nft` to `/etc/nftables.d/` to allow TCP port `8080`.
- **Firmware:** Proprietary blobs (`slpi.mbn`, `a630_sqe.fw`, `a630_zap.mbn`, `wlanmdsp.mbn`, LG sensor registry files) must be extracted from your own device's stock partitions.

## License

Individual kernel driver files retain their respective upstream/SPDX license headers (GPL-2.0). Userspace tools in `userspace/` are provided as-is for reference and experimentation.
