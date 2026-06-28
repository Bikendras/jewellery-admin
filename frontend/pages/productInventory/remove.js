import { useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";
import moment from "moment";
import {
  Select,
  Button,
  message,
  Form,
  Input,
  InputNumber,
  DatePicker,
  Spin,
} from "antd";

import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";
import {
  resolveInventoryVariantTargets,
  bindingLabelFromOptions,
  buildInventoryRemoveBindingOptions,
} from "../../util/inventoryBindingResolve";

const Default = ({
  open = false,
  inventoryProductId,
  preferredBindingKey = "",
  onSuccess,
}) => {
  const intl = useIntl();

  const { user } = useSelector(({ login }) => login);
  const [form] = Form.useForm();
  const [productCache, setProductCache] = useState(null);
  const [bindingOptions, setBindingOptions] = useState([]);
  const [loadingProduct, setLoadingProduct] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!open || !inventoryProductId) {
      return;
    }
    setLoadingProduct(true);
    setLoadError(false);
    axios
      .get(`${API_URL}/products/${inventoryProductId}`)
      .then((res) => {
        const p = res.data;
        setProductCache(p);
        const opts = buildInventoryRemoveBindingOptions(p);
        setBindingOptions(opts);
        const defaultKey =
          preferredBindingKey &&
          opts.some((o) => o.value === preferredBindingKey)
            ? preferredBindingKey
            : opts[0]?.value ?? "";
        form.setFieldsValue({
          inventoryBinding: defaultKey || undefined,
        });
      })
      .catch(() => {
        setLoadError(true);
        setProductCache(null);
        setBindingOptions([]);
        message.error("Could not load product for variant options.");
      })
      .finally(() => setLoadingProduct(false));
  }, [open, inventoryProductId, preferredBindingKey, form]);

  const tailFormItemLayout = {
    wrapperCol: {
      xs: {
        span: 24,
        offset: 0,
      },
      sm: {
        span: 16,
        offset: 8,
      },
    },
  };

  const onSubmit = async (Data) => {
    if (!productCache) {
      message.error("Product is still loading. Please wait.");
      return;
    }
    const bindingKey = Data.inventoryBinding;
    if (!bindingKey) {
      message.error("Please select where to remove stock from.");
      return;
    }
    const bindingLabel = bindingLabelFromOptions(bindingOptions, bindingKey);
    const targets = resolveInventoryVariantTargets(productCache, bindingKey);
    if (!targets.length) {
      message.error("No SKU found for this product.");
      return;
    }
    const variantId = targets[0];
    const { inventoryBinding, ...rest } = Data;
    const payload = {
      ...rest,
      inventoryBindingKey: bindingKey,
      inventoryBindingLabel: bindingLabel,
    };
    payload["created_user"] = { name: user.name, id: user.id };

    try {
      const res = await axios.post(
        `${API_URL}/productInventory/remove/${variantId}`,
        payload,
      );
      if (res.data?.variant === "error") {
        message.error(res.data.messagge);
      } else {
        message.success("Quantity Removed");
        onSuccess();
        form.resetFields();
      }
    } catch (e) {
      console.log(e);
      message.error("Remove failed. Please try again.");
    }
  };

  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  return (
    <div>
      <Spin spinning={loadingProduct && !!open}>
        <Form
          layout="vertical"
          form={form}
          name="remove"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          scrollToFirstError
        >
          <Form.Item
            name="inventoryBinding"
            label="Attach to"
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"],
              },
            ]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              disabled={loadError || !bindingOptions.length}
              placeholder="Type + Color variant"
              options={bindingOptions}
              style={{ width: "100%" }}
            />
          </Form.Item>
          <Form.Item
            name="quantity"
            label="Quantity"
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"],
              },
            ]}
          >
            <InputNumber style={{ width: "100%" }} min={1} />
          </Form.Item>
          <Form.Item
            name="date"
            label="Date"
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"],
              },
            ]}
            initialValue={moment()}
          >
            <DatePicker
              style={{ width: "100%" }}
              format="DD-MMM-YYYY"
              disabledDate={(current) =>
                current && current > moment().endOf("day")
              }
            />
          </Form.Item>
          <Form.Item name="description" label="Note">
            <Input />
          </Form.Item>

          <Form.Item {...tailFormItemLayout}>
            <Button
              type="primary"
              htmlType="submit"
              disabled={loadError || !productCache || loadingProduct}
            >
              <IntlMessages id="app.pages.common.save" />
            </Button>
          </Form.Item>
        </Form>
      </Spin>
    </div>
  );
};

export default Default;
