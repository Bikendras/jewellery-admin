import { useState, useEffect } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";
import router from "next/router";
import { CheckOutlined, CloseOutlined, UploadOutlined } from "@ant-design/icons";
import {
  Upload,
  Switch,
  TreeSelect,
  InputNumber,
  Space,
  Button,
  Card,
  message,
  Divider,
  Form,
  Input,
  Typography
} from "antd";
const { Title, Text } = Typography;
import func from "../../util/helpers/func";
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";

const Default = ({ getCategories = [] }) => {
  const intl = useIntl();
  const ROOT_CATEGORY_VALUE = "__root__";
  const [state, seTstate] = useState({ categories_id: ROOT_CATEGORY_VALUE });
  const fields = Object.entries(state).map(([name, value]) => ({
    name,
    value,
  }));
  const [displaySave, seTdisplaySave] = useState(true);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState("");
  const [dataCategories, seTdataCategories] = useState([
    {
      label: intl.messages["app.pages.category.rootCategory"],
      value: ROOT_CATEGORY_VALUE,
      key: ROOT_CATEGORY_VALUE,
    },
    ...getCategories,
  ]);
  const { user } = useSelector(({ login }) => login);
  const [form] = Form.useForm();

  const getDataCategory = () => {
    axios
      .get(`${API_URL}/categories`)
      .then((res) => {
        if (res.data.length > 0) {
          const data = func.getCategoriesTreeOptions(res.data);
          seTdataCategories([
            {
              label: intl.messages["app.pages.category.rootCategory"],
              value: ROOT_CATEGORY_VALUE,
              key: ROOT_CATEGORY_VALUE,
            },
            ...data,
          ]);
        }
      })
      .catch((err) => console.log(err));
  };

  // componentDidMount = useEffect
  useEffect(() => {
    getDataCategory();
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl);
    };
  }, [imagePreviewUrl, bannerPreviewUrl]);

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
    Data["created_user"] = { name: user.name, id: user.id };
    if (Data?.categories_id === ROOT_CATEGORY_VALUE) {
      Data["categories_id"] = null;
    }

    if (Data.image != undefined) {
      const formData = new FormData();
      formData.append("image", Data.image.file.originFileObj);

      const dataImage = await axios.post(
        `${API_URL}/upload/uploadCategoryImage`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
        console.log(dataImage.data)
      Data["image"] = dataImage.data.path.replace(/\\/g, '/').replace("public/", "/");
    } else {
      
    }

    if (Data.banner != undefined) {
      const formData = new FormData();
      formData.append("banner", Data.banner.file.originFileObj);

      const dataImage = await axios.post(
        `${API_URL}/upload/uploadCategoryBanner`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
        console.log(dataImage.data)
      Data["banner"] = dataImage.data.path.replace(/\\/g, '/').replace("public/", "/");
    } else {
      Data["banner"] = "";
    }

    axios
      .post(`${API_URL}/categories/add`, Data)
      .then((res) => {
        if (res.data.variant == "error") {
          message.error(
            intl.messages["app.pages.category.notAdded"] + res.data.messagge
          );
        } else {
          message.success(intl.messages["app.pages.category.added"]);

          router.push("/categories/list");
        }
      })
      .catch((err) => console.log(err));
  };

  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  return (
    <div>
      <Card className="card" title={intl.messages["app.pages.category.add"]}>
        <Form
          {...formItemLayout}
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          fields={fields}
          scrollToFirstError
        >
          <Form.Item
            name="categories_id"
            label={intl.messages["app.pages.common.category"]}
          >
            <TreeSelect
              style={{ width: "100%" }}
              value={state.categories_id}
              dropdownStyle={{ maxHeight: 400, overflow: "auto" }}
              treeData={dataCategories}
              placeholder="Please select"
              treeDefaultExpandAll
              filterOption={(input, option) => {
                const text = (option?.label ?? option?.title ?? "").toString();
                return text.toLowerCase().includes(input.toLowerCase());
              }}
              filterSort={(optionA, optionB) => {
                const a = (optionA?.label ?? optionA?.title ?? "").toString().toLowerCase();
                const b = (optionB?.label ?? optionB?.title ?? "").toString().toLowerCase();
                return a.localeCompare(b);
              }}
              onChange={(newValue) => {
                seTstate({ ...state, categories_id: newValue });
              }}
            />
          </Form.Item>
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
            label="Name"
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"],
              },
            ]}
          >
            <Input
              onChange={(e) => {
                seTstate({
                  ...state,
                  title: e.target.value,
                  seo: func.replaceSeoUrl(e.target.value),
                });
              }}
            />
          </Form.Item>

          <Form.Item
            name="description"
            label={intl.messages["app.pages.common.description"]}
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"],
              },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item name="seo" label="Seo Url" value={state.seo}>
            <Input />
          </Form.Item>
          {/*<Form.Item
            name="link"
            label={intl.messages["app.pages.category.otherLink"]}
          >
            <Input />
          </Form.Item>*/}
          <Form.Item
            name="image"
            label={intl.messages["app.pages.common.image"]}
          >
            <Upload
              accept="image/*"
              maxCount={1}
              listType="picture"
              beforeUpload={(file) => {
                const isJPG =
                  file.type === "image/jpeg" ||
                  file.type === "image/png" ||
                  file.type === "image/jpg" ||
                  file.type === "image/gif";
                if (!isJPG) {
                  message.error(intl.messages["app.pages.common.onlyImage"]);
                  seTdisplaySave(false);
                  return false;
                } else {
                  seTdisplaySave(true);

                  // prevent auto-upload; we upload on form submit
                  return false;
                }
              }}
              onChange={(info) => {
                if (info.fileList.length === 0) {
                  setImagePreviewUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return "";
                  });
                  return;
                }
                const f =
                  info?.fileList?.[0]?.originFileObj ||
                  info?.file?.originFileObj ||
                  null;
                if (!f) return;
                setImagePreviewUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return URL.createObjectURL(f);
                });
              }}
              onRemove={() => {
                seTdisplaySave(true);
                setImagePreviewUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return "";
                });
              }}
              showUploadList={{ showRemoveIcon: true }}
            >
              <Button icon={<UploadOutlined />}>
                {" "}
                <IntlMessages id="app.pages.common.selectFile" />
              </Button>
            </Upload>
            {imagePreviewUrl ? (
              <div style={{ marginTop: 10 }}>
                <img
                  src={imagePreviewUrl}
                  alt="Category preview"
                  style={{
                    maxWidth: 200,
                    maxHeight: 160,
                    borderRadius: 8,
                    border: "1px solid #e5e7eb",
                    objectFit: "contain",
                    background: "#fff",
                  }}
                />
              </div>
            ) : null}
          </Form.Item>
          <div style={{textAlign: "center", paddingBottom:"10px"}}>
            <Text type="danger">allowed files: jpeg,png,jpg,gif, mp4</Text><br/>
            <Text type="danger">Maximum Size: 200 kb</Text><br/>
            <Text type="danger">Recomended Size: 100 X 80</Text><br/>
          </div>

          <Form.Item
            name="banner"
            label="Upload Banner"
          >
            <Upload
              accept="image/*"
              maxCount={1}
              listType="picture"
              beforeUpload={(file) => {
                const isJPG =
                  file.type === "image/jpeg" ||
                  file.type === "image/png" ||
                  file.type === "image/jpg" ||
                  file.type === "image/gif";
                if (!isJPG) {
                  message.error(intl.messages["app.pages.common.onlyImage"]);
                  seTdisplaySave(false);
                  return false;
                } else {
                  seTdisplaySave(true);

                  // prevent auto-upload; we upload on form submit
                  return false;
                }
              }}
              onChange={(info) => {
                if (info.fileList.length === 0) {
                  setBannerPreviewUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return "";
                  });
                  return;
                }
                const f =
                  info?.fileList?.[0]?.originFileObj ||
                  info?.file?.originFileObj ||
                  null;
                if (!f) return;
                setBannerPreviewUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return URL.createObjectURL(f);
                });
              }}
              onRemove={() => {
                seTdisplaySave(true);
                setBannerPreviewUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return "";
                });
              }}
              showUploadList={{ showRemoveIcon: true }}
            >
              <Button icon={<UploadOutlined />}>
                {" "}
                <IntlMessages id="app.pages.common.selectFile" />
              </Button>
            </Upload>
            {bannerPreviewUrl ? (
              <div style={{ marginTop: 10 }}>
                <img
                  src={bannerPreviewUrl}
                  alt="Banner preview"
                  style={{
                    maxWidth: 240,
                    maxHeight: 160,
                    borderRadius: 8,
                    border: "1px solid #e5e7eb",
                    objectFit: "contain",
                    background: "#fff",
                  }}
                />
              </div>
            ) : null}
          </Form.Item>
          <div style={{textAlign: "center", paddingBottom:"10px"}}>
            <Text type="danger">allowed files: jpeg,png,jpg,gif, mp4</Text><br/>
            <Text type="danger">Maximum Size: 200 kb</Text><br/>
            <Text type="danger">Recomended Size: 100 X 80</Text><br/>
          </div>
          <Form.Item
            name="isActive"
            label={intl.messages["app.pages.common.visible"]}
          >
            <Switch
              checkedChildren={<CheckOutlined />}
              unCheckedChildren={<CloseOutlined />}
              defaultChecked
            />
          </Form.Item>
          <Form.Item
            name="showOnWeb"
            label="Display On Web Home"
          >
            <Switch
              checkedChildren={<CheckOutlined />}
              unCheckedChildren={<CloseOutlined />}
            />
          </Form.Item>
          <Form.Item
            name="showOnApp"
            label="Display On App Home"
          >
            <Switch
              checkedChildren={<CheckOutlined />}
              unCheckedChildren={<CloseOutlined />}
            />
          </Form.Item>
          <Divider />
          <Form.Item {...tailFormItemLayout}>
            <Space>
              <Button type="primary" htmlType="submit" disabled={!displaySave}>
                <IntlMessages id="app.pages.common.save" />
              </Button>
              <Button onClick={() => router.push("/categories/list")}>Cancel</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

Default.getInitialProps = async ({ req }) => {
  if (!req?.headers?.cookie) {
    return {};
  } else {
    const getDataCategories = await axios.get(`${API_URL}/categories`, {
      headers: req ? { cookie: req.headers.cookie } : undefined,
    });
    const options = Array.isArray(getDataCategories.data)
      ? func.getCategoriesTreeOptions(getDataCategories.data)
      : [];
    return { getCategories: options };
  }
};

export default Default;
