import { useState, useEffect } from "react";
import axios from "axios";
import { API_URL, IMG_URL } from "../../../config/config";
import { useRouter } from "next/router";
import { DeleteOutlined, UploadOutlined } from "@ant-design/icons";
import { Upload, Button, Card, message, Form, Input, Select, InputNumber, Space } from "antd";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";

const Default = () => {
  const intl = useIntl();
  const [state, seTstate] = useState({});
  const [form] = Form.useForm();
  const router = useRouter();
  const { id } = router.query;
  const [displaySave, seTdisplaySave] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fields, seTfields] = useState([]);

  useEffect(() => {
    if (!id) return;
    axios.get(`${API_URL}/masters/taxTypes/${id}`).then((response) => {
      seTstate(response.data);
      seTfields(Object.entries(response.data).map(([name, value]) => ({ name, value })));
    });
  }, [id]);

  const formItemLayout = {
    labelCol: { xs: { span: 24 }, sm: { span: 8 } },
    wrapperCol: { xs: { span: 24 }, sm: { span: 16 } },
  };

  const tailFormItemLayout = {
    wrapperCol: { xs: { span: 24, offset: 0 }, sm: { span: 16, offset: 8 } },
  };

  const onSubmit = async (Data) => {
    if (saving) return;
    Data.defaultValue = Number(Data.defaultValue) || 0;
    Data.valueType = Data.valueType === "fixed" ? "fixed" : "percent";

    setSaving(true);
    try {
      if (Data.image?.file?.originFileObj) {
        const formData = new FormData();
        formData.append("image", Data.image.file.originFileObj);
        const dataImage = await axios.post(`${API_URL}/upload/uploadtaxtypeimage`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        Data.image = dataImage.data.path.replace(/\\/g, "/").replace("public/", "/");
      } else if (state.image) {
        Data.image = state.image;
      } else {
        delete Data.image;
      }

      const res = await axios.post(`${API_URL}/masters/taxTypes/${id}`, Data);
      if (res.data.master === "error") {
        message.error("Tax type not updated");
      } else {
        message.success("Tax type updated");
        router.push("/masters/taxTypes/list");
      }
    } catch {
      message.error("Tax type not updated");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <Card className="card" title="Edit Tax Type">
        <Form {...formItemLayout} form={form} onFinish={onSubmit} fields={fields}>
          <Form.Item name="name" label="Tax name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="valueType" label="Rate type" rules={[{ required: true }]}>
            <Select>
              <Select.Option value="percent">Percent (%)</Select.Option>
              <Select.Option value="fixed">Fixed amount (₹)</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="defaultValue" label="Default rate / amount" rules={[{ required: true }]}>
            <InputNumber min={0} style={{ width: "100%" }} />
          </Form.Item>
          {state.image ? (
            <Form.Item label="Current image">
              <img src={/^https?:\/\//i.test(state.image) ? state.image : IMG_URL + state.image} height={64} alt="" />
            </Form.Item>
          ) : null}
          <Form.Item name="image" label={intl.messages["app.pages.common.image"]}>
            <Upload
              maxCount={1}
              beforeUpload={() => false}
              showUploadList={{ removeIcon: <DeleteOutlined /> }}
            >
              <Button icon={<UploadOutlined />}>Replace image</Button>
            </Upload>
          </Form.Item>
          <Form.Item {...tailFormItemLayout}>
            <Space>
              <Button
                type="primary"
                htmlType="submit"
                loading={saving}
                disabled={!displaySave || saving}
              >
                <IntlMessages id="app.pages.common.save" />
              </Button>
              <Button disabled={saving} onClick={() => router.push("/masters/taxTypes/list")}>
                Cancel
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default Default;
