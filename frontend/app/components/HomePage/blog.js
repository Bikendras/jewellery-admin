import { useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import { useRouter } from "next/router";
import { DeleteOutlined, PlusOutlined, UploadOutlined } from "@ant-design/icons";
import moment from "moment";
import {
  Upload,
  Image,
  Button,
  Card,
  message,
  Divider,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  DatePicker,
} from "antd";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";
import {
  canViewHomeContents,
  canEditHomeContents,
  canAddHomeContents,
  canDeleteHomeContents,
} from "../../../util/homeContentsPermissions";

const normUploadFileList = (e) => {
  if (Array.isArray(e)) return e;
  return e?.fileList;
};

const Blog = ({ section, device }) => {
  const intl = useIntl();
  const resolveImageSrc = (value) => {
    if (value == null || value === "") return "";
    const v = String(value).trim();
    if (!v) return "";
    if (/^https?:\/\//i.test(v)) return v;
    if (v.startsWith("//")) return `https:${v}`;
    if (/cloudinary\.com/i.test(v) && !/\s/.test(v)) {
      return /^https?:/i.test(v) ? v : `https://${v.replace(/^\/+/, "")}`;
    }
    return IMG_URL + v;
  };

  const [displaySave, seTdisplaySave] = useState(true);
  const [state, setState] = useState({});
  const [fields, setFields] = useState(
    Object.entries([]).map(([name, value]) => ({ name, value }))
  );

  const { user } = useSelector(({ login }) => login);
  const canView = canViewHomeContents(user);
  const canEdit = canEditHomeContents(user);
  const canAdd = canAddHomeContents(user);
  const canDelete = canDeleteHomeContents(user);
  const [form] = Form.useForm();

  const router = useRouter();

  const getOriginFileFromImageField = (imageField) => {
    if (!imageField || typeof imageField === "string") return null;
    if (imageField.file?.originFileObj) return imageField.file.originFileObj;
    const list = imageField.fileList || (Array.isArray(imageField) ? imageField : null);
    if (Array.isArray(list) && list.length) {
      const f = list[list.length - 1];
      return f?.originFileObj || null;
    }
    return null;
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

  const getDataFc = () => {
    if (!device || !section) return;
    if (!canView) {
      message.error("You are not authorized to view Home Contents");
      return;
    }
    axios.get(`${API_URL}/homeslider/getBanner/${device}/${section}`).then((response) => {
      const data = response.data;
      setState(data || {});
      if (!data) {
        setFields(null);
        return;
      }
      setFields(
        Object.entries(data).map(([name, value]) => {
          if (name === "blog" && Array.isArray(value)) {
            return {
              name,
              value: value.map((b) => {
                const img = b?.image;
                const row = { ...b, date: moment(b.date) };
                if (typeof img === "string" && img.trim()) {
                  const url = resolveImageSrc(img.trim());
                  row.image = [
                    {
                      uid: `-${String(b._id || "new")}-${img.length}`,
                      name: (img.split("/").pop() || "image").slice(0, 120),
                      status: "done",
                      url,
                      thumbUrl: url,
                    },
                  ];
                }
                return row;
              }),
            };
          }
          return { name, value };
        })
      );
    }).catch((err) => {
      const msg =
        err?.response?.data?.message?.messagge ||
        err?.response?.data?.messagge ||
        "Failed to load home contents";
      console.log(err);
      message.error(msg);
      setState({});
      setFields(null);
    });
  };

  const onSubmit = async (Data, { deleteOnly = false } = {}) => {
    if (!canEdit && !(deleteOnly && canDelete)) {
      message.error("You are not authorized to edit Home Contents");
      return;
    }
    const routeDevice = String(router.query?.device || device || "").trim();
    if (!routeDevice) {
      message.error("Page context missing; refresh and try again.");
      return;
    }
    const blogData = (Data.blog || []).map((b) => ({ ...b }));
    const payload = {
      ...Data,
      blog: blogData,
      created_user: { name: user.name, id: user.id },
    };
    try {
      if (deleteOnly && !canEdit) {
        payload.blog = blogData
          .filter((b) => b._id)
          .map((b) => ({
            _id: b._id,
            order: b.order,
            title: b.title,
            date: b.date,
            category: b.category,
            url: b.url,
            image:
              typeof b.image === "string"
                ? b.image
                : state.blog?.find((d) => String(d._id) === String(b._id))
                    ?.image || "",
          }));
      } else {
      for (const media of blogData) {
        let oldImage = null;
        if (media._id) {
          const oldImageData = state.blog?.find((details) => details._id == media._id);
          oldImage = oldImageData ? oldImageData.image : null;
        }

        const newFile = getOriginFileFromImageField(media.image);

        if (!newFile && Array.isArray(media.image)) {
          const done = media.image.find(
            (f) => f.status === "done" && (f.url || f.thumbUrl)
          );
          if (done) {
            media.image = done.url || done.thumbUrl;
          }
        }

        if (newFile) {
          if (oldImage) {
            axios.post(`${API_URL}/upload/deleteBannerImage`, {
              path: oldImage,
            });
          }
          const formData = new FormData();
          formData.append("image", newFile);
          formData.append("homeSection", "blog");
          formData.append("device", routeDevice);
          const dataImage = await axios.post(
            `${API_URL}/upload/uploadBannerImage?homeSection=${encodeURIComponent("blog")}&device=${encodeURIComponent(routeDevice)}`,
            formData,
            { headers: { "Content-Type": "multipart/form-data" } }
          );
          const p = dataImage.data?.path;
          if (!p) {
            message.error("Upload did not return an image URL");
            return;
          }
          media.image = String(p).replace(/\\/g, "/").replace("public/", "/");
        }
      }
      }
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.messagge ||
        err?.message ||
        "Upload failed";
      message.error(msg);
      return;
    }
    payload.section = section;
    payload.device = routeDevice;
    axios
      .post(`${API_URL}/homeslider/addBanner/${routeDevice}/${section}`, payload)
      .then((res) => {
        if (res.data.master == "error") {
          message.error("Not Updated" + res.data.messagge);
        } else {
          message.success("Updated");
          router.push(`/homePage/${routeDevice}/${section}`);
        }
      })
      .catch((err) => console.log(err));
  };

  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  useEffect(() => {
    getDataFc();
  }, [device, section]);

  if (!canView) {
    return (
      <div style={{ padding: 32, textAlign: "center", color: "#999" }}>
        You are not authorized to view Home Contents
      </div>
    );
  }

  return (
    <div>
      <Card className="card" title={`Manage Blogs`}>
        <Form
          layout="vertical"
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          fields={fields}
          scrollToFirstError
          initialValues={{ blog: [""] }}
        >
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="title" label="Title">
                <Input readOnly={!canEdit} />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="sub_title" label="Sub Title">
                <Input readOnly={!canEdit} />
              </Form.Item>
            </Col>
          </Row>

          <Divider />
          <Form.List name="blog">
            {(fields, { add, remove }) => (
              <>
                {fields.map((field, i) => (
                  <div key={field.key}>
                    <Form.Item name={[field.name, "_id"]} hidden={true}>
                      <Input />
                    </Form.Item>
                    <Row gutter={12}>
                      <Col span={4}>
                        <Form.Item
                          {...field}
                          label="Order"
                          name={[field.name, "order"]}
                          fieldKey={[field.fieldKey, "order"]}
                          rules={[
                            {
                              required: true,
                              message: intl.messages["app.pages.common.pleaseFill"],
                            },
                          ]}
                        >
                          <InputNumber style={{ width: "100%" }} disabled={!canEdit} />
                        </Form.Item>
                      </Col>

                      <Col span={8}>
                        <Form.Item
                          {...field}
                          label="Title"
                          name={[field.name, "title"]}
                          fieldKey={[field.fieldKey, "title"]}
                        >
                          <Input readOnly={!canEdit} />
                        </Form.Item>
                      </Col>
                      <Col span={4}>
                        <Form.Item
                          {...field}
                          label="Date"
                          name={[field.name, "date"]}
                          fieldKey={[field.fieldKey, "date"]}
                        >
                          <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" disabled={!canEdit} />
                        </Form.Item>
                      </Col>
                      <Col span={8}>
                        <Form.Item
                          {...field}
                          label="Category"
                          name={[field.name, "category"]}
                          fieldKey={[field.fieldKey, "category"]}
                        >
                          <Input readOnly={!canEdit} />
                        </Form.Item>
                      </Col>

                      <Col span={8}>
                        <Form.Item
                          {...field}
                          label="URL"
                          name={[field.name, "url"]}
                          fieldKey={[field.fieldKey, "url"]}
                        >
                          <Input readOnly={!canEdit} />
                        </Form.Item>
                      </Col>
                      <Col span={6}>
                        <Form.Item
                          name={[field.name, "image"]}
                          fieldKey={[field.fieldKey, "image"]}
                          label="Media"
                          valuePropName="fileList"
                          getValueFromEvent={normUploadFileList}
                          normalize={(v) => {
                            if (v == null || v === "") return [];
                            if (Array.isArray(v)) return v;
                            if (typeof v === "string" && v.trim()) {
                              const url = resolveImageSrc(v.trim());
                              return [
                                {
                                  uid: `-n-${url.length}`,
                                  name: "image",
                                  status: "done",
                                  url,
                                  thumbUrl: url,
                                },
                              ];
                            }
                            return [];
                          }}
                        >
                          <Upload
                            disabled={!canEdit}
                            maxCount={1}
                            showUploadList={{ showRemoveIcon: canEdit }}
                          >
                            {canEdit ? (
                              <Button icon={<UploadOutlined />}>
                                <IntlMessages id="app.pages.common.selectFile" />
                              </Button>
                            ) : null}
                          </Upload>
                        </Form.Item>
                      </Col>
                      <Col span={6}>
                        {state?.blog?.[i]?.image ? (
                          <Form.Item label={intl.messages["app.pages.common.uploatedImage"]}>
                            <Image
                              src={resolveImageSrc(state.blog[i].image)}
                              width={100}
                              alt=""
                            />
                          </Form.Item>
                        ) : null}
                      </Col>
                      <Col span={2}>
                        <Form.Item className="float-left">
                          {canDelete && fields.length > 1 ? (
                            <Button
                              type="danger"
                              shape="circle"
                              onClick={() => {
                                remove(field.name);
                                if (!canEdit && canDelete) {
                                  setTimeout(() => {
                                    form
                                      .validateFields()
                                      .then((values) =>
                                        onSubmit(values, { deleteOnly: true })
                                      )
                                      .catch(() => {});
                                  }, 0);
                                }
                              }}
                              icon={<DeleteOutlined />}
                            />
                          ) : null}
                        </Form.Item>
                      </Col>
                    </Row>
                    <Divider />
                  </div>
                ))}

                {canAdd ? (
                  <Form.Item className="float-right">
                    <Button
                      className="float-right"
                      type="dashed"
                      onClick={() => add()}
                      icon={<PlusOutlined />}
                    >
                      Add Blog
                    </Button>
                  </Form.Item>
                ) : null}
              </>
            )}
          </Form.List>
          <Divider />
          {canEdit ? (
            <Form.Item {...tailFormItemLayout}>
              <Button
                type="primary"
                htmlType="submit"
                disabled={!displaySave}
              >
                <IntlMessages id="app.pages.common.save" />
              </Button>
            </Form.Item>
          ) : null}
        </Form>
      </Card>
    </div>
  );
};

export default Blog;
