// SPDX-License-Identifier: GPL-2.0
/*
 * Sony IMX351 CMOS Image Sensor driver (LG V35 ThinQ rear main camera)
 * Register tables extracted from factory com.qti.sensormodule.imx351.bin.
 */

#include <linux/clk.h>
#include <linux/delay.h>
#include <linux/gpio/consumer.h>
#include <linux/i2c.h>
#include <linux/module.h>
#include <linux/pm_runtime.h>
#include <linux/regulator/consumer.h>
#include <media/v4l2-cci.h>
#include <media/v4l2-ctrls.h>
#include <media/v4l2-device.h>
#include <media/v4l2-fwnode.h>

#define IMX351_REG_CHIP_ID		CCI_REG16(0x0016)
#define IMX351_CHIP_ID			0x0351

#define IMX351_REG_MODE_SELECT		CCI_REG8(0x0100)
#define IMX351_MODE_STANDBY		0x00
#define IMX351_MODE_STREAMING		0x01

#define IMX351_REG_RESET		CCI_REG8(0x0103)
#define IMX351_REG_EXPOSURE		CCI_REG16(0x0202)
#define IMX351_REG_ANALOG_GAIN		CCI_REG16(0x0204)
#define IMX351_REG_DIGITAL_GAIN		CCI_REG16(0x020e)
#define IMX351_REG_FLL			CCI_REG16(0x0340)
#define IMX351_REG_LLP			CCI_REG16(0x0342)
#define IMX351_REG_TEST_PATTERN		CCI_REG16(0x0600)

#define IMX351_MBUS_CODE		MEDIA_BUS_FMT_SRGGB10_1X10
#define IMX351_LINK_FREQ_HZ		600000000ULL

#include "imx351_regs.h"
#include "imx351_modes.h"

static const s64 imx351_link_freqs[] = {
	IMX351_LINK_FREQ_HZ,
};

struct imx351_mode {
	u32 width;
	u32 height;
	u32 fll;
	u32 llp;
	u64 pixel_rate;
	const struct cci_reg_sequence *regs;
	unsigned int num_regs;
};

static const struct imx351_mode imx351_modes[] = {
	{
		.width = 2328,
		.height = 1744,
		.fll = 2780,
		.llp = 6032,
		.pixel_rate = 480000000ULL,
		.regs = imx351_mode_4_2328x1744,
		.num_regs = ARRAY_SIZE(imx351_mode_4_2328x1744),
	},
	{
		.width = 4656,
		.height = 3492,
		.fll = 3560,
		.llp = 6032,
		.pixel_rate = 480000000ULL,
		.regs = imx351_mode_0_4656x3492,
		.num_regs = ARRAY_SIZE(imx351_mode_0_4656x3492),
	},
};

static const char * const imx351_supply_names[] = {
	"vddio",
	"vdda",
	"vddd",
};

#define IMX351_NUM_SUPPLIES ARRAY_SIZE(imx351_supply_names)

struct imx351 {
	struct v4l2_subdev sd;
	struct media_pad pad;
	struct regmap *regmap;
	struct clk *mclk;
	struct gpio_desc *reset_gpio;
	struct regulator_bulk_data supplies[IMX351_NUM_SUPPLIES];

	struct v4l2_ctrl_handler ctrl_handler;
	struct v4l2_ctrl *link_freq;
	struct v4l2_ctrl *pixel_rate;
	struct v4l2_ctrl *hblank;
	struct v4l2_ctrl *vblank;
	struct v4l2_ctrl *exposure;
	struct v4l2_ctrl *analogue_gain;
	struct v4l2_ctrl *test_pattern;

	const struct imx351_mode *cur_mode;
	struct mutex mutex;
	bool streaming;
};

static inline struct imx351 *to_imx351(struct v4l2_subdev *sd)
{
	return container_of(sd, struct imx351, sd);
}

static int imx351_power_on(struct device *dev)
{
	struct v4l2_subdev *sd = dev_get_drvdata(dev);
	struct imx351 *imx = to_imx351(sd);
	int ret;

	ret = regulator_bulk_enable(IMX351_NUM_SUPPLIES, imx->supplies);
	if (ret) {
		dev_err(dev, "failed to enable regulators: %d\n", ret);
		return ret;
	}

	ret = clk_prepare_enable(imx->mclk);
	if (ret) {
		dev_err(dev, "failed to enable mclk: %d\n", ret);
		regulator_bulk_disable(IMX351_NUM_SUPPLIES, imx->supplies);
		return ret;
	}

	usleep_range(1000, 2000);
	gpiod_set_value_cansleep(imx->reset_gpio, 1);
	usleep_range(5000, 8000);
	gpiod_set_value_cansleep(imx->reset_gpio, 0);
	msleep(15);

	return 0;
}

static int imx351_power_off(struct device *dev)
{
	struct v4l2_subdev *sd = dev_get_drvdata(dev);
	struct imx351 *imx = to_imx351(sd);

	gpiod_set_value_cansleep(imx->reset_gpio, 1);
	clk_disable_unprepare(imx->mclk);
	regulator_bulk_disable(IMX351_NUM_SUPPLIES, imx->supplies);

	return 0;
}

static int imx351_identify(struct imx351 *imx)
{
	struct i2c_client *client = v4l2_get_subdevdata(&imx->sd);
	u64 val = 0;
	int ret;

	ret = cci_read(imx->regmap, IMX351_REG_CHIP_ID, &val, NULL);
	if (ret) {
		dev_err(&client->dev, "failed to read chip id: %d\n", ret);
		return ret;
	}
	if (val != IMX351_CHIP_ID) {
		dev_err(&client->dev, "chip id mismatch: got 0x%04llx expected 0x%04x\n",
			val, IMX351_CHIP_ID);
		return -ENXIO;
	}
	dev_info(&client->dev, "Sony IMX351 detected (chip id 0x%04llx)\n", val);
	return 0;
}

static int imx351_set_ctrl(struct v4l2_ctrl *ctrl)
{
	struct imx351 *imx = container_of(ctrl->handler, struct imx351, ctrl_handler);
	struct i2c_client *client = v4l2_get_subdevdata(&imx->sd);
	int ret = 0;

	if (pm_runtime_get_if_in_use(&client->dev) <= 0)
		return 0;

	switch (ctrl->id) {
	case V4L2_CID_EXPOSURE:
		ret = cci_write(imx->regmap, IMX351_REG_EXPOSURE, ctrl->val, NULL);
		break;
	case V4L2_CID_ANALOGUE_GAIN:
		ret = cci_write(imx->regmap, IMX351_REG_ANALOG_GAIN, ctrl->val, NULL);
		break;
	case V4L2_CID_VBLANK:
		ret = cci_write(imx->regmap, IMX351_REG_FLL,
				imx->cur_mode->height + ctrl->val, NULL);
		break;
	case V4L2_CID_TEST_PATTERN:
		ret = cci_write(imx->regmap, IMX351_REG_TEST_PATTERN, ctrl->val, NULL);
		break;
	default:
		break;
	}

	pm_runtime_put(&client->dev);
	return ret < 0 ? ret : 0;
}

static const struct v4l2_ctrl_ops imx351_ctrl_ops = {
	.s_ctrl = imx351_set_ctrl,
};

static int imx351_start_streaming(struct imx351 *imx)
{
	struct i2c_client *client = v4l2_get_subdevdata(&imx->sd);
	int ret = 0;

	ret = cci_multi_reg_write(imx->regmap, imx351_init_regs,
				  ARRAY_SIZE(imx351_init_regs), NULL);
	if (ret) {
		dev_err(&client->dev, "init regs write failed: %d\n", ret);
		return ret;
	}

	ret = cci_multi_reg_write(imx->regmap, imx->cur_mode->regs,
				  imx->cur_mode->num_regs, NULL);
	if (ret) {
		dev_err(&client->dev, "mode regs write failed: %d\n", ret);
		return ret;
	}

	ret = __v4l2_ctrl_handler_setup(imx->sd.ctrl_handler);
	if (ret < 0)
		return ret;

	ret = cci_write(imx->regmap, IMX351_REG_MODE_SELECT,
			IMX351_MODE_STREAMING, NULL);
	if (ret) {
		dev_err(&client->dev, "stream on failed: %d\n", ret);
		return ret;
	}

	imx->streaming = true;
	dev_info(&client->dev, "IMX351 streaming %ux%u\n",
		 imx->cur_mode->width, imx->cur_mode->height);
	return 0;
}

static void imx351_stop_streaming(struct imx351 *imx)
{
	cci_write(imx->regmap, IMX351_REG_MODE_SELECT,
		  IMX351_MODE_STANDBY, NULL);
	imx->streaming = false;
}

static int imx351_set_stream(struct v4l2_subdev *sd, int enable)
{
	struct imx351 *imx = to_imx351(sd);
	struct i2c_client *client = v4l2_get_subdevdata(sd);
	int ret = 0;

	mutex_lock(&imx->mutex);
	if (enable) {
		ret = pm_runtime_resume_and_get(&client->dev);
		if (ret < 0) {
			mutex_unlock(&imx->mutex);
			return ret;
		}
		ret = imx351_start_streaming(imx);
		if (ret) {
			imx351_stop_streaming(imx);
			pm_runtime_put(&client->dev);
		}
	} else {
		imx351_stop_streaming(imx);
		pm_runtime_put(&client->dev);
	}
	mutex_unlock(&imx->mutex);
	return ret;
}

static int imx351_enum_mbus_code(struct v4l2_subdev *sd,
				 struct v4l2_subdev_state *state,
				 struct v4l2_subdev_mbus_code_enum *code)
{
	if (code->index > 0)
		return -EINVAL;
	code->code = IMX351_MBUS_CODE;
	return 0;
}

static int imx351_enum_frame_size(struct v4l2_subdev *sd,
				  struct v4l2_subdev_state *state,
				  struct v4l2_subdev_frame_size_enum *fse)
{
	if (fse->index >= ARRAY_SIZE(imx351_modes) ||
	    fse->code != IMX351_MBUS_CODE)
		return -EINVAL;
	fse->min_width = imx351_modes[fse->index].width;
	fse->max_width = imx351_modes[fse->index].width;
	fse->min_height = imx351_modes[fse->index].height;
	fse->max_height = imx351_modes[fse->index].height;
	return 0;
}

static int imx351_get_fmt(struct v4l2_subdev *sd,
			  struct v4l2_subdev_state *state,
			  struct v4l2_subdev_format *fmt)
{
	struct imx351 *imx = to_imx351(sd);

	mutex_lock(&imx->mutex);
	if (fmt->which == V4L2_SUBDEV_FORMAT_TRY) {
		fmt->format = *v4l2_subdev_state_get_format(state, fmt->pad);
	} else {
		fmt->format.width = imx->cur_mode->width;
		fmt->format.height = imx->cur_mode->height;
		fmt->format.code = IMX351_MBUS_CODE;
		fmt->format.field = V4L2_FIELD_NONE;
		fmt->format.colorspace = V4L2_COLORSPACE_RAW;
	}
	mutex_unlock(&imx->mutex);
	return 0;
}

static int imx351_set_fmt(struct v4l2_subdev *sd,
			  struct v4l2_subdev_state *state,
			  struct v4l2_subdev_format *fmt)
{
	struct imx351 *imx = to_imx351(sd);
	const struct imx351_mode *mode;

	mode = v4l2_find_nearest_size(imx351_modes, ARRAY_SIZE(imx351_modes),
				      width, height,
				      fmt->format.width, fmt->format.height);
	fmt->format.width = mode->width;
	fmt->format.height = mode->height;
	fmt->format.code = IMX351_MBUS_CODE;
	fmt->format.field = V4L2_FIELD_NONE;
	fmt->format.colorspace = V4L2_COLORSPACE_RAW;

	if (fmt->which == V4L2_SUBDEV_FORMAT_TRY) {
		*v4l2_subdev_state_get_format(state, fmt->pad) = fmt->format;
		return 0;
	}

	mutex_lock(&imx->mutex);
	if (imx->streaming) {
		mutex_unlock(&imx->mutex);
		return -EBUSY;
	}
	imx->cur_mode = mode;
	mutex_unlock(&imx->mutex);
	return 0;
}

static int imx351_init_state(struct v4l2_subdev *sd,
			     struct v4l2_subdev_state *state)
{
	struct v4l2_mbus_framefmt *mf = v4l2_subdev_state_get_format(state, 0);

	mf->width = imx351_modes[0].width;
	mf->height = imx351_modes[0].height;
	mf->code = IMX351_MBUS_CODE;
	mf->field = V4L2_FIELD_NONE;
	mf->colorspace = V4L2_COLORSPACE_RAW;
	return 0;
}

static const struct v4l2_subdev_video_ops imx351_video_ops = {
	.s_stream = imx351_set_stream,
};

static const struct v4l2_subdev_pad_ops imx351_pad_ops = {
	.enum_mbus_code = imx351_enum_mbus_code,
	.enum_frame_size = imx351_enum_frame_size,
	.get_fmt = imx351_get_fmt,
	.set_fmt = imx351_set_fmt,
};

static const struct v4l2_subdev_ops imx351_subdev_ops = {
	.video = &imx351_video_ops,
	.pad = &imx351_pad_ops,
};

static const struct v4l2_subdev_internal_ops imx351_internal_ops = {
	.init_state = imx351_init_state,
};

static const char * const imx351_tp_menu[] = {
	"Disabled",
	"Solid Colour",
	"100% Colour Bars",
	"Fade to Grey Colour Bars",
	"PN9",
};

static int imx351_init_controls(struct imx351 *imx)
{
	struct v4l2_ctrl_handler *hdl = &imx->ctrl_handler;
	u32 hblank = imx->cur_mode->llp - imx->cur_mode->width;
	u32 vblank = imx->cur_mode->fll - imx->cur_mode->height;

	v4l2_ctrl_handler_init(hdl, 8);
	hdl->lock = &imx->mutex;

	imx->link_freq = v4l2_ctrl_new_int_menu(hdl, &imx351_ctrl_ops,
						V4L2_CID_LINK_FREQ,
						ARRAY_SIZE(imx351_link_freqs) - 1,
						0, imx351_link_freqs);
	if (imx->link_freq)
		imx->link_freq->flags |= V4L2_CTRL_FLAG_READ_ONLY;

	imx->pixel_rate = v4l2_ctrl_new_std(hdl, &imx351_ctrl_ops,
					    V4L2_CID_PIXEL_RATE,
					    imx->cur_mode->pixel_rate,
					    imx->cur_mode->pixel_rate, 1,
					    imx->cur_mode->pixel_rate);
	imx->hblank = v4l2_ctrl_new_std(hdl, &imx351_ctrl_ops,
					V4L2_CID_HBLANK, hblank, hblank, 1, hblank);
	if (imx->hblank)
		imx->hblank->flags |= V4L2_CTRL_FLAG_READ_ONLY;

	imx->vblank = v4l2_ctrl_new_std(hdl, &imx351_ctrl_ops,
					V4L2_CID_VBLANK, 16, 0xfff0, 1, vblank);
	imx->exposure = v4l2_ctrl_new_std(hdl, &imx351_ctrl_ops,
					  V4L2_CID_EXPOSURE, 4,
					  imx->cur_mode->fll - 10, 1,
					  imx->cur_mode->fll - 20);
	imx->analogue_gain = v4l2_ctrl_new_std(hdl, &imx351_ctrl_ops,
					       V4L2_CID_ANALOGUE_GAIN,
					       0, 480, 1, 256);
	imx->test_pattern = v4l2_ctrl_new_std_menu_items(hdl, &imx351_ctrl_ops,
							 V4L2_CID_TEST_PATTERN,
							 ARRAY_SIZE(imx351_tp_menu) - 1,
							 0, 0, imx351_tp_menu);
	if (hdl->error) {
		int err = hdl->error;

		v4l2_ctrl_handler_free(hdl);
		return err;
	}
	imx->sd.ctrl_handler = hdl;
	return 0;
}

static int imx351_probe(struct i2c_client *client)
{
	struct device *dev = &client->dev;
	struct imx351 *imx;
	int i, ret;

	imx = devm_kzalloc(dev, sizeof(*imx), GFP_KERNEL);
	if (!imx)
		return -ENOMEM;

	imx->regmap = devm_cci_regmap_init_i2c(client, 16);
	if (IS_ERR(imx->regmap))
		return dev_err_probe(dev, PTR_ERR(imx->regmap),
				     "failed to init cci regmap\n");

	imx->mclk = devm_clk_get(dev, NULL);
	if (IS_ERR(imx->mclk))
		return dev_err_probe(dev, PTR_ERR(imx->mclk), "failed to get mclk\n");

	imx->reset_gpio = devm_gpiod_get(dev, "reset", GPIOD_OUT_HIGH);
	if (IS_ERR(imx->reset_gpio))
		return dev_err_probe(dev, PTR_ERR(imx->reset_gpio),
				     "failed to get reset gpio\n");

	for (i = 0; i < IMX351_NUM_SUPPLIES; i++)
		imx->supplies[i].supply = imx351_supply_names[i];
	ret = devm_regulator_bulk_get(dev, IMX351_NUM_SUPPLIES, imx->supplies);
	if (ret)
		return dev_err_probe(dev, ret, "failed to get supplies\n");

	mutex_init(&imx->mutex);
	imx->cur_mode = &imx351_modes[0];

	v4l2_i2c_subdev_init(&imx->sd, client, &imx351_subdev_ops);
	imx->sd.internal_ops = &imx351_internal_ops;
	imx->sd.flags |= V4L2_SUBDEV_FL_HAS_DEVNODE;
	imx->pad.flags = MEDIA_PAD_FL_SOURCE;
	imx->sd.entity.function = MEDIA_ENT_F_CAM_SENSOR;

	ret = media_entity_pads_init(&imx->sd.entity, 1, &imx->pad);
	if (ret)
		goto err_mutex;

	ret = imx351_power_on(dev);
	if (ret)
		goto err_entity;

	ret = imx351_identify(imx);
	if (ret) {
		imx351_power_off(dev);
		goto err_entity;
	}

	ret = imx351_init_controls(imx);
	if (ret) {
		imx351_power_off(dev);
		goto err_entity;
	}

	pm_runtime_set_active(dev);
	pm_runtime_enable(dev);
	pm_runtime_idle(dev);

	ret = v4l2_async_register_subdev_sensor(&imx->sd);
	if (ret) {
		pm_runtime_disable(dev);
		pm_runtime_set_suspended(dev);
		imx351_power_off(dev);
		v4l2_ctrl_handler_free(&imx->ctrl_handler);
		goto err_entity;
	}

	return 0;

err_entity:
	media_entity_cleanup(&imx->sd.entity);
err_mutex:
	mutex_destroy(&imx->mutex);
	return ret;
}

static void imx351_remove(struct i2c_client *client)
{
	struct v4l2_subdev *sd = i2c_get_clientdata(client);
	struct imx351 *imx = to_imx351(sd);

	v4l2_async_unregister_subdev(sd);
	media_entity_cleanup(&sd->entity);
	v4l2_ctrl_handler_free(&imx->ctrl_handler);
	pm_runtime_disable(&client->dev);
	if (!pm_runtime_status_suspended(&client->dev))
		imx351_power_off(&client->dev);
	pm_runtime_set_suspended(&client->dev);
	mutex_destroy(&imx->mutex);
}

static const struct dev_pm_ops imx351_pm_ops = {
	SET_RUNTIME_PM_OPS(imx351_power_off, imx351_power_on, NULL)
};

static const struct of_device_id imx351_of_match[] = {
	{ .compatible = "sony,imx351" },
	{ }
};
MODULE_DEVICE_TABLE(of, imx351_of_match);

static struct i2c_driver imx351_i2c_driver = {
	.driver = {
		.name = "imx351",
		.pm = &imx351_pm_ops,
		.of_match_table = imx351_of_match,
	},
	.probe = imx351_probe,
	.remove = imx351_remove,
};
module_i2c_driver(imx351_i2c_driver);

MODULE_DESCRIPTION("Sony IMX351 CMOS Image Sensor Driver (LG V35)");
MODULE_LICENSE("GPL");
