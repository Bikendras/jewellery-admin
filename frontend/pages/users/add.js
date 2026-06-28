import { useState, useEffect } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";
import { useRouter } from "next/router";
import {
  Space,
  Button,
  Card,
  message,
  Divider,
  Form,
  Input,
  Select,
  Alert,
} from "antd";
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";

const formItemLayout = {
  labelCol: { xs: { span: 24 }, sm: { span: 8 } },
  wrapperCol: { xs: { span: 24 }, sm: { span: 16 } },
};
const tailLayout = {
  wrapperCol: { xs: { span: 24, offset: 0 }, sm: { span: 16, offset: 8 } },
};

const AddUser = () => {
  const intl = useIntl();
  const router = useRouter();
  const { user } = useSelector(({ login }) => login);
  const [form] = Form.useForm();
  const [userType, setUserType] = useState("staff");
  const [submitting, setSubmitting] = useState(false);

  const isAdmin =
    user &&
    user.isCustomer === false &&
    user.isStaff === false &&
    user.isManager === false;
  const canAdd = Boolean(
    isAdmin || user?.role?.superadmin || user?.role?.["staff/add"],
  );

  if (!canAdd) {
    return (
      <Alert
        type="error"
        showIcon
        message="Access Denied"
        description="You are not authorized to add users."
        style={{ margin: 32 }}
      />
    );
  }

  const prefixSelector = (
    <Form.Item name="prefix" noStyle initialValue="91">
      <Select style={{ width: 80 }}>
        <Select.Option value="91">+91</Select.Option>
        <Select.Option value="90">+90</Select.Option>
        <Select.Option value="1">+1</Select.Option>
        <Select.Option value="44">+44</Select.Option>
        <Select.Option value="971">+971</Select.Option>
      </Select>
    </Form.Item>
  );

  const onSubmit = (values) => {
    setSubmitting(true);
    const payload = {
      ...values,
      created_user: { name: user.name, id: user.id },
      isCustomer: false,
      isStaff: userType === "staff",
      isManager: userType === "manager",
    };
    delete payload.confirm;

    axios
      .post(`${API_URL}/users/add`, payload)
      .then((res) => {
        if (res.data.variant === "error") {
          message.error(res.data.messagge || "Failed to add user");
        } else {
          message.success("User added successfully");
          const createdId = res?.data?.data?._id;
          if (createdId) {
            router.push(`/users/${createdId}?from=users`);
          } else {
            router.push("/users/list");
          }
        }
      })
      .catch(() => message.error("An error occurred. Please try again."))
      .finally(() => setSubmitting(false));
  };

  return (
    <div>
      <Card
        className="card"
        title="Add New User"
        extra={
          <Button onClick={() => router.push("/users/list")}>
            Back to List
          </Button>
        }
      >
        <Form
          {...formItemLayout}
          form={form}
          name="addUser"
          onFinish={onSubmit}
          scrollToFirstError
          initialValues={{ prefix: "91" }}
        >
          <Form.Item label="Role">
            <Select
              value={userType}
              onChange={setUserType}
              options={[
                { label: "Staff", value: "staff" },
                { label: "Manager", value: "manager" },
              ]}
            />
          </Form.Item>

          <Form.Item
            name="username"
            label={intl.messages["app.pages.common.userName"] || "Email"}
            rules={[
              {
                required: true,
                type: "email",
                message: intl.messages["app.pages.common.inputNotValid"] || "Please enter a valid email",
              },
            ]}
          >
            <Input placeholder="email@example.com" />
          </Form.Item>

          <Form.Item
            name="password"
            label={intl.messages["app.pages.common.password"] || "Password"}
            rules={[
              { required: true, message: intl.messages["app.pages.common.pleaseFill"] || "Please enter a password" },
              { min: 6, message: "Password must be at least 6 characters" },
            ]}
            hasFeedback
          >
            <Input.Password />
          </Form.Item>

          <Form.Item
            name="confirm"
            label={intl.messages["app.pages.common.confirmPassword"] || "Confirm Password"}
            dependencies={["password"]}
            hasFeedback
            rules={[
              { required: true, message: "Please confirm your password" },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue("password") === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(
                    new Error(
                      intl.messages["app.pages.common.passwordNotMatch"] ||
                      "Passwords do not match"
                    )
                  );
                },
              }),
            ]}
          >
            <Input.Password />
          </Form.Item>

          <Form.Item
            name="name"
            label={intl.messages["app.pages.customers.name"] || "First Name"}
            rules={[
              {
                required: true,
                whitespace: true,
                message: intl.messages["app.pages.common.pleaseFill"] || "Please enter a name",
              },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="surname"
            label={intl.messages["app.pages.customers.surname"] || "Last Name"}
            rules={[
              {
                required: true,
                whitespace: true,
                message: intl.messages["app.pages.common.pleaseFill"] || "Please enter a surname",
              },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="phone"
            label={intl.messages["app.pages.customers.phone"] || "Phone"}
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"] || "Please enter a phone number",
              },
              {
                pattern: /^\d{10}$/,
                message: "Phone number must be exactly 10 digits",
              },
            ]}
          >
            <Input
              inputMode="numeric"
              maxLength={10}
              addonBefore={prefixSelector}
              style={{ width: "100%" }}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                form.setFieldsValue({ phone: digits });
              }}
            />
          </Form.Item>

          <Divider />

          <Form.Item {...tailLayout}>
            <Space>
              <Button type="primary" htmlType="submit" loading={submitting}>
                <IntlMessages id="app.pages.common.save" />
              </Button>
              <Button onClick={() => router.push("/users/list")}>
                Cancel
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default AddUser;
