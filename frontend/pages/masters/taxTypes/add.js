import { useState, useEffect } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../../config/config";
import { useRouter } from "next/router";
import { DeleteOutlined, UploadOutlined } from "@ant-design/icons";
import { Upload, Button, Card, message, Form, Input, Select, InputNumber, Space } from "antd";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";

const Default = () => {
  const intl = useIntl();
  const { user } = useSelector(({ login }) => login);
  const isAdminUser = Boolean(
    user &&
      user.isCustomer === false &&
      user.isStaff === false &&
      user.isManager === false,
  );
  const [form] = Form.useForm();
  const router = useRouter();
  const [displaySave, seTdisplaySave] = useState(true);
  const [saving, setSaving] = useState(false);

  const formItemLayout = {
    labelCol: { xs: { span: 24 }, sm: { span: 8 } },
    wrapperCol: { xs: { span: 24 }, sm: { span: 16 } },
  };

  const tailFormItemLayout = {
    wrapperCol: { xs: { span: 24, offset: 0 }, sm: { span: 16, offset: 8 } },
  };

  const onSubmit = async (Data) => {
    if (saving) return;
    Data.created_user = { name: user.name, id: user.id };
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
      } else {
        delete Data.image;
      }

      const res = await axios.post(`${API_URL}/masters/taxTypes/add`, Data);
      if (res.data.master === "error") {
        message.error("Tax type not added");
      } else {
        message.success("Tax type added");
        router.push("/masters/taxTypes/list");
      }
    } catch {
      message.error("Tax type not added");
    } finally {
      setSaving(false);
    }
  };

  if (!isAdminUser) {
    return null;
  }

  return (
    <div>
      <Card className="card" title="Add Tax Type">
        <Form
          {...formItemLayout}
          form={form}
          name="add"
          onFinish={onSubmit}
          initialValues={{ valueType: "percent", defaultValue: 3, isActive: true }}
        >
          <Form.Item name="name" label="Tax name" rules={[{ required: true, message: "Required" }]}>
            <Input placeholder="e.g. GST, VAT" />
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
          <Form.Item
            name="defaultValue"
            label="Default rate / amount"
            rules={[{ required: true, message: "Required" }]}
          >
            <InputNumber min={0} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="image" label={intl.messages["app.pages.common.image"]}>
            <Upload
              maxCount={1}
              beforeUpload={(file) => {
                const ok = ["image/jpeg", "image/png", "image/jpg", "image/webp", "image/gif"].includes(
                  file.type
                );
                if (!ok) {
                  message.error("Only images allowed");
                  seTdisplaySave(false);
                  return false;
                }
                seTdisplaySave(true);
                return false;
              }}
              showUploadList={{ removeIcon: <DeleteOutlined onClick={() => seTdisplaySave(true)} /> }}
            >
              <Button icon={<UploadOutlined />}>
                <IntlMessages id="app.pages.common.selectFile" />
              </Button>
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
