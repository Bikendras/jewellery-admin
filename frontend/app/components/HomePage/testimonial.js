import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import { useRouter } from "next/router";
import { DeleteOutlined, PlusOutlined, UploadOutlined } from "@ant-design/icons";
import {
  Upload,
  Image,
  Button,
  Card,
  Spin,
  message,
  Divider,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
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

const TESTIMONIAL_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "image/avif",
];

const Testimonial = ({ section, device }) => {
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
  const testimonialFetchGen = useRef(0);
  const [testimonialLoading, setTestimonialLoading] = useState(false);
  const [saving, setSaving] = useState(false);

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
    const gen = ++testimonialFetchGen.current;
    setTestimonialLoading(true);
    axios
      .get(`${API_URL}/homeslider/getBanner/${device}/${section}`)
      .then((response) => {
        if (gen !== testimonialFetchGen.current) return;
        const data = response.data;
        setState(data || {});
        if (!data) {
          setFields(null);
          return;
        }
        setFields(
          Object.entries(data).map(([name, value]) => {
            if (name === "testimonial" && Array.isArray(value)) {
              return {
                name,
                value: value.map((t) => {
                  const img = t?.image;
                  const row = { ...t };
                  if (typeof img === "string" && img.trim()) {
                    const url = resolveImageSrc(img.trim());
                    row.image = [
                      {
                        uid: `-${String(t._id || "new")}-${img.length}`,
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
      })
      .catch((err) => {
        if (gen !== testimonialFetchGen.current) return;
        const msg =
          err?.response?.data?.message?.messagge ||
          err?.response?.data?.messagge ||
          "Failed to load home contents";
        console.log(err);
        message.error(msg);
        setState({});
        setFields(null);
      })
      .finally(() => {
        if (gen === testimonialFetchGen.current) {
          setTestimonialLoading(false);
        }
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

    setSaving(true);
    try {
      const rows = (Data.testimonial || []).map((t) => ({ ...t }));
      const payload = {
        ...Data,
        testimonial: rows,
        created_user: { name: user.name, id: user.id },
      };
      try {
        if (deleteOnly && !canEdit) {
          payload.testimonial = rows
            .filter((t) => t._id)
            .map((t) => ({
              _id: t._id,
              order: t.order,
              name: t.name,
              star: t.star,
              review: t.review,
              image:
                typeof t.image === "string"
                  ? t.image
                  : state.testimonial?.find((d) => String(d._id) === String(t._id))
                      ?.image || "",
            }));
        } else {
          for (const media of rows) {
            let oldImage = null;
            if (media._id) {
              const prev = state.testimonial?.find((d) => d._id == media._id);
              oldImage = prev ? prev.image : null;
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
              formData.append("homeSection", "testimonial");
              formData.append("device", routeDevice);
              const dataImage = await axios.post(
                `${API_URL}/upload/uploadBannerImage?homeSection=${encodeURIComponent("testimonial")}&device=${encodeURIComponent(routeDevice)}`,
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
      const res = await axios.post(
        `${API_URL}/homeslider/addBanner/${routeDevice}/${section}`,
        payload
      );
      if (res.data.master == "error") {
        message.error("Not Updated" + res.data.messagge);
      } else {
        message.success("Updated");
        router.push(`/homePage/${routeDevice}/${section}`);
      }
    } catch (err) {
      console.log(err);
    } finally {
      setSaving(false);
    }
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
      <Spin
        spinning={testimonialLoading}
        tip={intl.formatMessage({
          id: "app.pages.common.loadingList",
          defaultMessage: "Loading…",
        })}
      >
      <Card className="card" title={`Manage Testimonials`}>
        <Form
          layout="vertical"
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          fields={fields}
          scrollToFirstError
          initialValues={{ testimonial: [""] }}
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
          <Form.List name="testimonial">
            {(fields, { add, remove }) => (
              <>
                {fields.map((field, i) => (
                  <div key={field.key}>
                    <Form.Item name={[field.name, "_id"]} hidden={true}>
                      <Input />
                    </Form.Item>
                    <Row gutter={12}>
                      <Col span={2}>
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

                      <Col span={4}>
                        <Form.Item
                          {...field}
                          label="Name"
                          name={[field.name, "name"]}
                          fieldKey={[field.fieldKey, "name"]}
                        >
                          <Input readOnly={!canEdit} />
                        </Form.Item>
                      </Col>
                      <Col span={2}>
                        <Form.Item
                          {...field}
                          label="Star"
                          name={[field.name, "star"]}
                          fieldKey={[field.fieldKey, "star"]}
                        >
                          <InputNumber style={{ width: "100%" }} disabled={!canEdit} />
                        </Form.Item>
                      </Col>
                      <Col span={8}>
                        <Form.Item
                          {...field}
                          label="Review"
                          name={[field.name, "review"]}
                          fieldKey={[field.fieldKey, "review"]}
                        >
                          <Input readOnly={!canEdit} />
                        </Form.Item>
                      </Col>

                      <Col span={3}>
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
                            accept={TESTIMONIAL_IMAGE_TYPES.join(",")}
                            beforeUpload={(file) => {
                              const byName =
                                /\.(jpe?g|png|gif|webp|svg|avif)$/i.test(
                                  file.name || ""
                                );
                              const byType =
                                !file.type ||
                                TESTIMONIAL_IMAGE_TYPES.includes(file.type);
                              if (!byType && !byName) {
                                message.error(
                                  "Allowed: JPEG, PNG, GIF, WebP, SVG, AVIF (max 200MB)."
                                );
                                return false;
                              }
                              return true;
                            }}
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
                      <Col span={3}>
                        {state?.testimonial?.[i]?.image ? (
                          <Form.Item label={intl.messages["app.pages.common.uploatedImage"]}>
                            <Image
                              src={resolveImageSrc(state.testimonial[i].image)}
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
                      Add Testimonial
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
                loading={saving}
                disabled={!displaySave || saving}
              >
                <IntlMessages id="app.pages.common.save" />
              </Button>
            </Form.Item>
          ) : null}
        </Form>
      </Card>
      </Spin>
    </div>
  );
};

export default Testimonial;
