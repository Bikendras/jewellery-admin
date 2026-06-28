import { useState, useEffect } from "react";
import axios from "axios";
import { API_URL, IMG_URL } from "../../config/config";
import router from "next/router";
import { DeleteOutlined, UploadOutlined } from "@ant-design/icons";
import {
  Upload,
  Image,
  InputNumber,
  Space,
  Button,
  Card,
  message,
  Divider,
  Form,
  Input,
} from "antd";
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";

const Default = ({ getData = [] }) => {
  const intl = useIntl();
  const [state, seTstate] = useState(getData);
  const [displaySave, seTdisplaySave] = useState(true);
  const [form] = Form.useForm();
  const { id } = router.query;

  function getDataFc() {
    if (!id) return;
    axios
      .get(`${API_URL}/orderstatus/${id}`)
      .then((response) => {
        const row = response.data || {};
        seTstate(row);
        form.setFieldsValue({
          order: row.order != null ? Number(row.order) : 0,
          title: row.title ?? "",
          colorCode: row.colorCode ?? "",
          className: row.className ?? "",
        });
      })
      .catch((err) => {
        const msg =
          err?.response?.data?.message?.messagge ||
          err?.response?.data?.messagge ||
          "Failed to load order status";
        message.error(msg);
        router.push("/orderstatus/list");
      });
  }
  useEffect(() => {
    if (id) getDataFc();
  }, [id]);

  const formItemLayout = {
    labelCol: {
      xs: { span: 24 },
      sm: { span: 8 },
    },
    wrapperCol: {
      xs: { span: 24 },
      sm: { span: 16 },
    },
  };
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
    const payload = {
      order: Data.order != null && Data.order !== "" ? Number(Data.order) : 0,
      title: Data.title,
      colorCode: Data.colorCode,
      className: Data.className,
    };

    if (Data.image != undefined && state.image != Data.image) {
      axios.post(`${API_URL}/upload/deleteorderstatusimage`, {
        path: state.image,
      });

      const formData = new FormData();
      formData.append("image", Data.image.file.originFileObj);

      const dataImage = await axios.post(
        `${API_URL}/upload/uploadorderstatusimage`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      payload.image = dataImage.data.path.replace("public/", "/");
    }

    axios
      .post(`${API_URL}/orderstatus/${id}`, payload)
      .then((res) => {
        if (res.data.variant == "error") {
          message.error(
            intl.messages["app.pages.orderStatus.notUpdated"] +
            res.data.messagge
          );
        } else {
          message.success(intl.messages["app.pages.orderStatus.updated"]);

          router.push("/orderstatus/list");
        }
      })
      .catch((err) => console.log(err));
  };

  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  return (
    <div>
      <Card
        className="card"
        title={intl.messages["app.pages.orderStatus.edit"]}
      >
        <Form
          {...formItemLayout}
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          scrollToFirstError
        >
          <Form.Item
            name="order"
            label={intl.messages["app.pages.common.order"]}
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"],
              },
            ]}
          >
            <InputNumber style={{ width: 200 }} />
          </Form.Item>

          <Form.Item
            name="title"
            label={intl.messages["app.pages.common.title"]}
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"],
              },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="colorCode"
            label="Color Code"
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="className"
            label="Class Name"
          >
            <Input />
          </Form.Item>

          {/* <Form.Item
            name="image"
            label={intl.messages["app.pages.common.image"]}
          >
            <Upload
              maxCount={1}
              beforeUpload={(file) => {
                const isJPG =
                  file.type === "image/jpeg" ||
                  file.type === "image/png" ||
                  file.type === "image/jpg" ||
                  file.type === "image/gif" ||
                  file.type === "image/svg+xml";
                if (!isJPG) {
                  message.error(intl.messages["app.pages.common.onlyImage"]);
                  seTdisplaySave(false);
                  return false;
                } else {
                  seTdisplaySave(true);
                  return true;
                }
              }}
              showUploadList={{
                removeIcon: (
                  <DeleteOutlined onClick={() => seTdisplaySave(true)} />
                ),
              }}
            >
              <Button icon={<UploadOutlined />}>
                <IntlMessages id="app.pages.common.selectFile" />
              </Button>
            </Upload>
          </Form.Item>
          <Form.Item
            name="image"
            label={intl.messages["app.pages.common.uploatedImage"]}
          >
            <Image src={IMG_URL + state.image} width={200} />
          </Form.Item> */}

          <Divider />
          <Form.Item {...tailFormItemLayout}>
            <Space>
              <Button type="primary" htmlType="submit" disabled={!displaySave}>
                <IntlMessages id="app.pages.common.save" />
              </Button>
              <Button onClick={() => router.push("/orderstatus/list")}>Cancel</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

Default.getInitialProps = async ({ req, query }) => {
  if (!req?.headers?.cookie) {
    return {};
  } else {
    const getData = await axios.get(API_URL + "/orderstatus/" + query.id, {
      headers: req ? { cookie: req.headers.cookie } : undefined,
    });
    const geTdataManipulate = getData.data;

    return { getData: geTdataManipulate };
  }
};

export default Default;
