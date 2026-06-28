import { useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";
import moment from "moment";
import {
  Select,
  Button,
  message,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  DatePicker,
  Spin,
} from "antd";

import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";
import {
  buildInventoryVariantBindingOptions,
  defaultVariantBindingKey,
} from "../../util/productImageBindings";
import {
  resolveInventoryVariantTargets,
  bindingLabelFromOptions,
} from "../../util/inventoryBindingResolve";

const Default = ({
  open = false,
  inventoryProductId,
  preferredBindingKey = "",
  vendorList,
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
        const opts = buildInventoryVariantBindingOptions(p);
        setBindingOptions(opts);
        const defaultKey =
          preferredBindingKey &&
          opts.some((o) => o.value === preferredBindingKey)
            ? preferredBindingKey
            : defaultVariantBindingKey(p) || opts[0]?.value || "";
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
    const bindingKey = String(Data.inventoryBinding || "").trim();
    if (!bindingKey) {
      message.error("Please select a variant to attach stock to.");
      return;
    }
    const bindingLabel = bindingLabelFromOptions(bindingOptions, bindingKey);
    const targets = resolveInventoryVariantTargets(productCache, bindingKey);
    if (!targets.length) {
      message.error("No SKU found for this product; cannot add stock.");
      return;
    }
    const { inventoryBinding, ...rest } = Data;
    const payload = {
      ...rest,
      inventoryBindingKey: bindingKey,
      inventoryBindingLabel: bindingLabel,
    };
    payload["created_user"] = { name: user.name, id: user.id };

    try {
      for (let i = 0; i < targets.length; i++) {
        const vid = targets[i];
        const res = await axios.post(
          `${API_URL}/productInventory/add/${vid}`,
          payload,
        );
        if (res.data?.variant === "error") {
          message.error(res.data.messagge || "Add failed");
          return;
        }
      }
      if (targets.length > 1) {
        message.success(`Quantity added to ${targets.length} SKU(s).`);
      } else {
        message.success("Quantity Added");
      }
      onSuccess();
      form.resetFields();
    } catch (e) {
      console.log(e);
      message.error("Add failed. Please try again.");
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
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          scrollToFirstError
        >
          <Row gutter={12}>
            <Col span={24}>
              <Form.Item
                name="inventoryBinding"
                label="Attach to"
                rules={[
                  {
                    validator: (_, v) => {
                      if (v === undefined || v === null || v === "") {
                        return Promise.reject(
                          new Error(
                            intl.messages["app.pages.common.pleaseFill"] ||
                              "Please select",
                          ),
                        );
                      }
                      return Promise.resolve();
                    },
                  },
                ]}
              >
                <Select
                  allowClear={false}
                  showSearch
                  optionFilterProp="label"
                  disabled={loadError || !bindingOptions.length}
                  placeholder="Select variant"
                  options={bindingOptions}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item
                name="vendor"
                label="Select Vendor"
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <Select
                  style={{ width: "100%" }}
                  options={vendorList}
                  placeholder="Select Vendor"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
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
            </Col>
            <Col span={12}>
              <Form.Item name="purchasePrice" label="Purchase Price">
                <InputNumber style={{ width: "100%" }} min={0} />
              </Form.Item>
            </Col>
            <Col span={24}>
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
            </Col>

            <Col span={24}>
              <Form.Item name="description" label="Note">
                <Input />
              </Form.Item>
            </Col>
          </Row>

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
