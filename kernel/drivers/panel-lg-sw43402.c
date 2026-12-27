// SPDX-License-Identifier: GPL-2.0+
/*
 * LG SW43402 1440x2880 cmd-mode DSC P-OLED panel driver (LG V35 ThinQ / judyp)
 * Init/off sequences & DSC 1.1 parameters extracted from stock dtbo_b entry 10.
 */

#include <linux/backlight.h>
#include <linux/delay.h>
#include <linux/gpio/consumer.h>
#include <linux/module.h>
#include <linux/of.h>
#include <linux/regulator/consumer.h>

#include <video/mipi_display.h>

#include <drm/drm_mipi_dsi.h>
#include <drm/drm_panel.h>
#include <drm/drm_probe_helper.h>
#include <drm/display/drm_dsc.h>
#include <drm/display/drm_dsc_helper.h>

struct sw43402_panel {
	struct drm_panel base;
	struct mipi_dsi_device *link;

	struct gpio_desc *reset_gpio;
	struct gpio_desc *en1_gpio;
	struct gpio_desc *en2_gpio;

	struct drm_dsc_config dsc;
};

static inline struct sw43402_panel *to_sw43402(struct drm_panel *panel)
{
	return container_of(panel, struct sw43402_panel, base);
}

static void sw43402_reset(struct sw43402_panel *ctx)
{
	/* Factory qcom,mdss-dsi-reset-sequence = <1 10 0 10 1 25> (active-low GPIO) */
	gpiod_set_value_cansleep(ctx->reset_gpio, 0);
	usleep_range(10000, 11000);
	gpiod_set_value_cansleep(ctx->reset_gpio, 1);
	usleep_range(10000, 11000);
	gpiod_set_value_cansleep(ctx->reset_gpio, 0);
	usleep_range(25000, 26000);
}

static int sw43402_prepare(struct drm_panel *panel)
{
	struct sw43402_panel *ctx = to_sw43402(panel);

	/* Factory lge,panel-on-pin-seq = <0 1 2  1 1 5> */
	if (ctx->en1_gpio) {
		gpiod_set_value_cansleep(ctx->en1_gpio, 1);
		usleep_range(2000, 3000);
	}
	if (ctx->en2_gpio) {
		gpiod_set_value_cansleep(ctx->en2_gpio, 1);
		usleep_range(5000, 6000);
	}

	sw43402_reset(ctx);
	return 0;
}

static int sw43402_enable(struct drm_panel *panel)
{
	struct sw43402_panel *ctx = to_sw43402(panel);
	struct mipi_dsi_multi_context dsi_ctx = { .dsi = ctx->link };
	struct drm_dsc_picture_parameter_set pps;

	ctx->link->mode_flags |= MIPI_DSI_MODE_LPM;

	/* Factory ON_COMMAND from stock dtbo_b entry 10 */
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xb0, 0x20, 0x43);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0x3d, 0x00);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xf2, 0x00);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xff, 0x03, 0x00);
	mipi_dsi_msleep(&dsi_ctx, 1);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, MIPI_DCS_SET_TEAR_ON);
	mipi_dsi_dcs_exit_sleep_mode_multi(&dsi_ctx);
	mipi_dsi_msleep(&dsi_ctx, 60);

	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0x51, 0x9e);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0x53, 0x07);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0x55, 0x0c);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xb0, 0xa5, 0x00);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xb2,
				     0x5d, 0x41, 0x04, 0x8c, 0x00, 0xff,
				     0xff, 0x15, 0x00, 0x00, 0x00, 0x00);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xe8, 0x08, 0x90, 0x10, 0x25);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xd4,
				     0x10, 0x00, 0xff, 0x60, 0x30, 0x40, 0x50,
				     0x20, 0x20, 0x20, 0x20, 0xa0, 0x00, 0x20,
				     0x00, 0x34, 0xa0, 0x08, 0xda, 0xda, 0x4a);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xfb, 0x03, 0x77);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xed, 0x13, 0x00, 0x07, 0x00, 0x13);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xe2,
				     0x20, 0x0d, 0x08, 0xa8, 0x0a, 0xaa, 0x04,
				     0xa4, 0x80, 0x80, 0x80, 0x5c, 0x5c, 0x5c);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xe7,
				     0x00, 0x0d, 0x76, 0x1f, 0x00, 0x0d, 0x4a,
				     0x44, 0x0d, 0x76, 0x25, 0x00, 0x0d, 0x0d,
				     0x0d, 0x0d, 0x4a, 0x00);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xce,
				     0x81, 0x1f, 0x0f, 0x01, 0x24, 0x68, 0x22,
				     0x20, 0x04, 0x01, 0x00, 0x80, 0xff, 0x88,
				     0x08, 0x02, 0x00, 0x00);
	mipi_dsi_msleep(&dsi_ctx, 90);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xe7,
				     0x00, 0x0d, 0x76, 0x1f, 0x00, 0x0d, 0x0d,
				     0x44, 0x0d, 0x76, 0x25, 0x00, 0x0d, 0x0d,
				     0x0d, 0x0d, 0x4a, 0x00);
	mipi_dsi_msleep(&dsi_ctx, 70);

	/* Send DSC 1.1 PPS and enable compression */
	drm_dsc_pps_payload_pack(&pps, ctx->link->dsc);
	mipi_dsi_picture_parameter_set_multi(&dsi_ctx, &pps);
	mipi_dsi_compression_mode_ext_multi(&dsi_ctx, true,
					    MIPI_DSI_COMPRESSION_DSC, 0);

	/* Factory POST_PANEL_ON */
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xb0, 0xa5, 0x00);
	mipi_dsi_msleep(&dsi_ctx, 60);
	mipi_dsi_dcs_set_display_on_multi(&dsi_ctx);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xb0, 0x00, 0x00);

	return dsi_ctx.accum_err;
}

static int sw43402_disable(struct drm_panel *panel)
{
	struct sw43402_panel *ctx = to_sw43402(panel);
	struct mipi_dsi_multi_context dsi_ctx = { .dsi = ctx->link };

	ctx->link->mode_flags &= ~MIPI_DSI_MODE_LPM;

	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xb0, 0xa5, 0x00);
	mipi_dsi_msleep(&dsi_ctx, 60);
	mipi_dsi_dcs_set_display_off_multi(&dsi_ctx);
	mipi_dsi_dcs_enter_sleep_mode_multi(&dsi_ctx);
	mipi_dsi_msleep(&dsi_ctx, 150);
	mipi_dsi_dcs_write_seq_multi(&dsi_ctx, 0xb0, 0x00, 0x00);

	return dsi_ctx.accum_err;
}

static int sw43402_unprepare(struct drm_panel *panel)
{
	struct sw43402_panel *ctx = to_sw43402(panel);

	gpiod_set_value_cansleep(ctx->reset_gpio, 1);
	if (ctx->en2_gpio) {
		gpiod_set_value_cansleep(ctx->en2_gpio, 0);
		usleep_range(5000, 6000);
	}
	if (ctx->en1_gpio)
		gpiod_set_value_cansleep(ctx->en1_gpio, 0);

	return 0;
}

static const struct drm_display_mode sw43402_mode = {
	/* 1440x2880 @ 60Hz, hfp=92, hpw=32, hbp=48, vfp=10, vpw=1, vbp=25 */
	.clock = (1440 + 92 + 32 + 48) * (2880 + 10 + 1 + 25) * 60 / 1000,

	.hdisplay = 1440,
	.hsync_start = 1440 + 92,
	.hsync_end = 1440 + 92 + 32,
	.htotal = 1440 + 92 + 32 + 48,

	.vdisplay = 2880,
	.vsync_start = 2880 + 10,
	.vsync_end = 2880 + 10 + 1,
	.vtotal = 2880 + 10 + 1 + 25,

	.width_mm = 68,
	.height_mm = 136,

	.type = DRM_MODE_TYPE_DRIVER | DRM_MODE_TYPE_PREFERRED,
};

static int sw43402_get_modes(struct drm_panel *panel,
			     struct drm_connector *connector)
{
	return drm_connector_helper_get_modes_fixed(connector, &sw43402_mode);
}

static int sw43402_bl_update_status(struct backlight_device *bl)
{
	struct mipi_dsi_device *dsi = bl_get_data(bl);
	u8 brightness = backlight_get_brightness(bl);

	return mipi_dsi_dcs_write(dsi, MIPI_DCS_SET_DISPLAY_BRIGHTNESS,
				  &brightness, 1);
}

static const struct backlight_ops sw43402_bl_ops = {
	.update_status = sw43402_bl_update_status,
};

static int sw43402_bl_init(struct sw43402_panel *ctx)
{
	struct device *dev = &ctx->link->dev;
	const struct backlight_properties props = {
		.type = BACKLIGHT_RAW,
		.brightness = 0x9e,
		.max_brightness = 0xff,
	};

	ctx->base.backlight = devm_backlight_device_register(dev, dev_name(dev),
							     dev, ctx->link,
							     &sw43402_bl_ops,
							     &props);
	if (IS_ERR(ctx->base.backlight))
		return dev_err_probe(dev, PTR_ERR(ctx->base.backlight),
				     "Failed to register backlight\n");
	return 0;
}

static const struct drm_panel_funcs sw43402_funcs = {
	.prepare = sw43402_prepare,
	.enable = sw43402_enable,
	.disable = sw43402_disable,
	.unprepare = sw43402_unprepare,
	.get_modes = sw43402_get_modes,
};

static int sw43402_probe(struct mipi_dsi_device *dsi)
{
	struct device *dev = &dsi->dev;
	struct sw43402_panel *ctx;
	int ret;

	ctx = devm_drm_panel_alloc(dev, __typeof(*ctx), base,
				   &sw43402_funcs, DRM_MODE_CONNECTOR_DSI);
	if (IS_ERR(ctx))
		return PTR_ERR(ctx);

	ctx->reset_gpio = devm_gpiod_get(dev, "reset", GPIOD_OUT_LOW);
	if (IS_ERR(ctx->reset_gpio))
		return dev_err_probe(dev, PTR_ERR(ctx->reset_gpio),
				     "Failed to get reset gpio\n");

	ctx->en1_gpio = devm_gpiod_get_optional(dev, "en1", GPIOD_OUT_LOW);
	if (IS_ERR(ctx->en1_gpio))
		return dev_err_probe(dev, PTR_ERR(ctx->en1_gpio),
				     "Failed to get en1 gpio\n");

	ctx->en2_gpio = devm_gpiod_get_optional(dev, "en2", GPIOD_OUT_LOW);
	if (IS_ERR(ctx->en2_gpio))
		return dev_err_probe(dev, PTR_ERR(ctx->en2_gpio),
				     "Failed to get en2 gpio\n");

	dsi->mode_flags = MIPI_DSI_MODE_LPM | MIPI_DSI_CLOCK_NON_CONTINUOUS;
	dsi->format = MIPI_DSI_FMT_RGB888;
	dsi->lanes = 4;

	ctx->link = dsi;
	mipi_dsi_set_drvdata(dsi, ctx);

	ret = sw43402_bl_init(ctx);
	if (ret < 0)
		return ret;

	ctx->base.prepare_prev_first = true;
	drm_panel_add(&ctx->base);

	/* DSC 1.1 parameters from stock dtbo_b entry 10 */
	ctx->dsc.dsc_version_major = 1;
	ctx->dsc.dsc_version_minor = 1;
	ctx->dsc.slice_height = 16;
	ctx->dsc.slice_width = 720;
	ctx->dsc.slice_count = 2;
	ctx->dsc.bits_per_component = 8;
	ctx->dsc.bits_per_pixel = 8 << 4;
	ctx->dsc.block_pred_enable = true;

	dsi->dsc = &ctx->dsc;

	ret = mipi_dsi_attach(dsi);
	if (ret < 0) {
		drm_panel_remove(&ctx->base);
		return dev_err_probe(dev, ret, "Failed to attach DSI\n");
	}

	return 0;
}

static void sw43402_remove(struct mipi_dsi_device *dsi)
{
	struct sw43402_panel *ctx = mipi_dsi_get_drvdata(dsi);
	int ret;

	ret = mipi_dsi_detach(dsi);
	if (ret < 0)
		dev_err(&dsi->dev, "failed to detach from DSI host: %d\n", ret);

	drm_panel_remove(&ctx->base);
}

static const struct of_device_id sw43402_of_match[] = {
	{ .compatible = "lg,sw43402" },
	{ /* sentinel */ }
};
MODULE_DEVICE_TABLE(of, sw43402_of_match);

static struct mipi_dsi_driver sw43402_driver = {
	.driver = {
		.name = "panel-lg-sw43402",
		.of_match_table = sw43402_of_match,
	},
	.probe = sw43402_probe,
	.remove = sw43402_remove,
};
module_mipi_dsi_driver(sw43402_driver);

MODULE_DESCRIPTION("LG SW43402 1440x2880 DSC cmd-mode P-OLED panel driver");
MODULE_LICENSE("GPL");
