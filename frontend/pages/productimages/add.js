import { useState, useEffect } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../config/config";
import router from "next/router";
import {
  DeleteOutlined,
  PlusOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  Upload,
  Image,
  InputNumber,
  Space,
  Button,
  Card,
  message,
  Modal,
  Divider,
  Form,
  Input,
  Select,
  Typography
} from "antd";
const { Title, Text } = Typography;
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";
import {
  buildMediaBindingOptions,
  applyMediaBindingToPayload,
} from "../../util/productImageBindings";
import UploadWithInlinePreview from "../../util/UploadWithInlinePreview";
import {
  getOriginFileFromUploadValue,
  uploadFileListHasOriginFile,
} from "../../util/imageFileUtils";

const Default = ({ getProducts = [] }) => {
  const intl = useIntl();
  const rawId = router.query?.id;
  const lockedProductId =
    typeof rawId === "string" ? rawId : Array.isArray(rawId) ? rawId[0] : null;
  const ALLOWED_UPLOAD_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/webp",
    "video/mp4",
  ]);
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
  const MAX_GIF_BYTES = 10 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 10 * 1024 * 1024;

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewIsVideo, setPreviewIsVideo] = useState(false);

  const closePreview = () => {
    if (previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewOpen(false);
    setPreviewUrl("");
    setPreviewIsVideo(false);
  };

  const openFilePreview = (file) => {
    const obj = file?.originFileObj;
    const url = file?.url || (obj ? URL.createObjectURL(obj) : "");
    const mime = obj?.type || file?.type || "";
    setPreviewUrl(url);
    setPreviewIsVideo(classifyMime(mime) === "video");
    setPreviewOpen(true);
  };

  const classifyMime = (mime) => {
    if (!mime) return "other";
    if (mime === "image/gif") return "gif";
    if (mime.startsWith("video/")) return "video";
    if (mime.startsWith("image/")) return "image";
    return "other";
  };

  const maxBytesForMime = (mime) => {
    const k = classifyMime(mime);
    if (k === "gif") return MAX_GIF_BYTES;
    if (k === "video") return MAX_VIDEO_BYTES;
    if (k === "image") return MAX_IMAGE_BYTES;
    return MAX_VIDEO_BYTES;
  };

  const sizeMessageForMime = (mime) => {
    const k = classifyMime(mime);
    if (k === "gif") return "GIF too large. Maximum size is 10 MB.";
    if (k === "video") return "Video too large. Maximum size is 10 MB.";
    return "Image too large. Maximum size is 10 MB.";
  };
  const INITIAL_ARRAY_IMAGE = [
    { order: 1 },
    { order: 2 }
  ];
  const [displaySave, seTdisplaySave] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dataProducts, seTdataProducts] = useState([
    { label: intl.messages["app.pages.productimages.nonProduct"], value: null },
    ...getProducts,
  ]);
  const [lockedProductLabel, setLockedProductLabel] = useState("");
  const [mediaBindingOptions, setMediaBindingOptions] = useState([
  ]);
  const { user } = useSelector(({ login }) => login);
  const [form] = Form.useForm();

  const loadMediaBindingOptions = (productId) => {
    if (!productId) {
      setMediaBindingOptions([]);
      return;
    }
    axios
      .get(`${API_URL}/products/${productId}`)
      .then((res) => {
        setMediaBindingOptions(
          buildMediaBindingOptions(res.data).filter((o) => o && o.value),
        );
      })
      .catch(() => setMediaBindingOptions([]));
  };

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

  const getDataProducts = () => {
    axios
      .get(`${API_URL}/products`)
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : res.data?.data ?? [];
        if (list.length > 0) {
          const dataManipulate = [];
          for (const i in list) {
            const row = list[i];
            if (!row?.variant_products?.[0]) continue;
            dataManipulate.push({
              label: row.variant_products[0].productCode + " - " + row.productName,
              value: row._id,
            });
          }
          seTdataProducts([
            { label: intl.messages["app.pages.productimages.nonProduct"], value: null },
            ...dataManipulate,
          ]);
        }
      })
      .catch((err) => console.log(err));
  };

  useEffect(() => {
    if (!router.isReady) return;
    if (lockedProductId) {
      const pid = lockedProductId;
      form.setFieldsValue({ product_id: pid });
      axios
        .get(`${API_URL}/products/${pid}`)
        .then((res) => {
          const row = res.data;
          const code = row?.variant_products?.[0]?.productCode;
          const name = row?.productName || "";
          setLockedProductLabel([code, name].filter(Boolean).join(" — ") || pid);
          setMediaBindingOptions(
            buildMediaBindingOptions(row).filter((o) => o && o.value),
          );
        })
        .catch(() => {
          setLockedProductLabel(pid);
          setMediaBindingOptions([]);
        });
    } else {
      getDataProducts();
    }
  }, [router.isReady, lockedProductId]);

  const onSubmit = async (Data) => {
    if (saving) return;
    try {
      const items = Array.isArray(Data.arrayImage) ? Data.arrayImage : [];
      const uploadItems = items.filter((x) => uploadFileListHasOriginFile(x?.image));
      if (!Data.product_id) {
        message.error("Please select product.");
        return;
      }
      if (!uploadItems.length) {
        message.error("Please select at least one image/video.");
        return;
      }

      setSaving(true);

      for (const value of uploadItems) {
        value["created_user"] = { name: user.name, id: user.id };
        value["product_id"] = Data.product_id;

        const imageFile = getOriginFileFromUploadValue(value?.image);

        if (!imageFile) continue;

        const formData = new FormData();
        formData.append("file", imageFile);
        formData.append("folder", "products");

        const dataImage = await axios.post(`${API_URL}/common-upload/single`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        value["image"] = dataImage?.data?.file?.url;
        value["mimeType"] = dataImage?.data?.file?.mimeType || imageFile.type;
        applyMediaBindingToPayload(value.mediaBinding || "", value);
        delete value.mediaBinding;
        delete value.productVariant;

        const res = await axios.post(`${API_URL}/productimages/add`, value);
        if (res.data?.variant === "error") {
          throw new Error(res.data?.messagge || "Product image save failed");
        }
      }

      message.success(intl.messages["app.pages.productimages.added"]);
      router.push(
        "/productimages/list?id=" + (lockedProductId || Data.product_id || "")
      );
    } catch (err) {
      console.log(err);
      message.error(
        err?.message ||
          "Upload failed. Please check file type/size (max 10 MB) and try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  return (
    <div>
      <Card
        className="card"
        title={intl.messages["app.pages.productimages.add"]}
      >
        <Form
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          initialValues={{ arrayImage: INITIAL_ARRAY_IMAGE }}
          scrollToFirstError
          {...formItemLayout}
        >
          {lockedProductId ? (
            <>
              <Form.Item name="product_id" hidden initialValue={lockedProductId}>
                <Input type="hidden" />
              </Form.Item>
              <Form.Item label="Product">
                <Input readOnly value={lockedProductLabel || lockedProductId} />
              </Form.Item>
            </>
          ) : (
            <Form.Item name="product_id" label="Product">
              <Select
                style={{ width: "100%" }}
                dropdownStyle={{ maxHeight: 400, overflow: "auto" }}
                options={dataProducts}
                placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                treeDefaultExpandAll
                onChange={(newValue) => {
                  loadMediaBindingOptions(newValue);
                }}
              />
            </Form.Item>
          )}
          <div style={{textAlign: "center", paddingBottom:"10px"}}>
            <Text type="danger">allowed files: jpeg,png,jpg,gif, mp4</Text><br/>
            <Text type="danger">Maximum Size: image 10 MB, GIF 10 MB, video 10 MB</Text><br/>
            <Text type="danger">Recomended Size: 400 X 300</Text><br/>
            <Text type="secondary">Use Camera or Select file — images can be cropped, rotated, and resized before upload.</Text><br/>
          </div>
          
          <Form.List name="arrayImage">
            {(fields, { add }) => (
              <>
                {fields.map((field, i) => (
                  <div className="grid grid-cols-12 " key={i}>
                    <div className="col-span-3"></div>
                    <Form.Item
                      label={intl.messages["app.pages.common.order"]}
                      initialValue={1 + i}
                      className="col-span-3"
                      name={[field.name, "order"]}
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
                      name={[field.name, "title"]}
                      label={intl.messages["app.pages.common.title"]}
                      className="col-span-3"
                    >
                      <Input />
                    </Form.Item>

                    <Form.Item
                      name={[field.name, "mediaBinding"]}
                      label="Attach to"
                      className="col-span-3"
                    >
                      <Select
                        allowClear
                        showSearch
                        optionFilterProp="label"
                        placeholder="Select variant"
                        options={mediaBindingOptions}
                        style={{ width: "100%" }}
                      />
                    </Form.Item>

                    <Form.Item
                      name={[field.name, "image"]}
                      label={intl.messages["app.pages.common.image"]}
                      className="col-span-3"
                      valuePropName="fileList"
                      getValueFromEvent={(e) =>
                        Array.isArray(e?.fileList) ? e.fileList : []
                      }
                    >
                      <UploadWithInlinePreview
                        enableImageAdjust
                        showCamera
                        maxCount={1}
                        accept="image/*,image/gif,video/mp4"
                        onOpenPreview={openFilePreview}
                        beforeUpload={(file) => {
                          const isAllowed = ALLOWED_UPLOAD_MIME_TYPES.has(file.type);
                          if (!isAllowed) {
                            message.error(
                              "Only images, GIFs, and mp4 videos are allowed"
                            );
                            seTdisplaySave(false);
                            return Upload.LIST_IGNORE;
                          }
                          const maxBytes = maxBytesForMime(file.type);
                          if (file.size > maxBytes) {
                            message.error(sizeMessageForMime(file.type));
                            seTdisplaySave(false);
                            return Upload.LIST_IGNORE;
                          }
                          seTdisplaySave(true);
                          return false;
                        }}
                        showUploadList={{
                          showPreviewIcon: false,
                          removeIcon: (
                            <DeleteOutlined
                              onClick={() => seTdisplaySave(true)}
                            />
                          ),
                        }}
                      >
                        <Button icon={<UploadOutlined />}>
                          <IntlMessages id="app.pages.common.selectFile" />{" "}
                        </Button>
                      </UploadWithInlinePreview>
                      
                    </Form.Item>
                    
                  </div>
                ))}

                <Form.Item className="float-right">
                  <Button
                    className="float-right"
                    type="dashed"
                    onClick={() => {
                      add();
                    }}
                    icon={<PlusOutlined />}
                  >
                    <IntlMessages id="app.pages.common.addItem" />
                  </Button>
                </Form.Item>
              </>
            )}
          </Form.List>

          <Divider />
          <Form.Item className="float-right">
            <Space>
              <Button
                type="primary"
                htmlType="submit"
                loading={saving}
                disabled={!displaySave || saving}
              >
                <IntlMessages id="app.pages.common.save" />
              </Button>
              <Button
                onClick={() =>
                  router.push(
                    "/productimages/list?id=" +
                      (lockedProductId || form.getFieldValue("product_id") || "")
                  )
                }
              >
                Cancel
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Modal
        visible={previewOpen && previewIsVideo}
        title="Preview"
        footer={null}
        onCancel={closePreview}
        destroyOnClose
      >
        <video src={previewUrl} controls style={{ width: "100%" }} />
      </Modal>
      {previewUrl && !previewIsVideo ? (
        <Image
          style={{ display: "none" }}
          src={previewUrl}
          preview={{
            visible: previewOpen,
            src: previewUrl,
            onVisibleChange: (visible) => {
              if (!visible) closePreview();
            },
          }}
        />
      ) : null}
    </div>
  );
};

Default.getInitialProps = async ({ req, query }) => {
  if (!req?.headers?.cookie) {
    return {};
  }
  if (query?.id) {
    return { getProducts: [] };
  }
  const getDataProducts = await axios.get(`${API_URL}/products`, {
    headers: req ? { cookie: req.headers.cookie } : undefined,
  });
  const getDataProductsManipulate = [];
  const list = Array.isArray(getDataProducts.data)
    ? getDataProducts.data
    : getDataProducts.data?.data ?? [];
  if (list.length > 0) {
    for (const i in list) {
      const row = list[i];
      if (!row?.variant_products?.[0]) continue;
      getDataProductsManipulate.push({
        label: row.variant_products[0].productCode + " - " + row.productName,
        value: row._id,
      });
    }
  }
  return { getProducts: getDataProductsManipulate };
};

export default Default;
