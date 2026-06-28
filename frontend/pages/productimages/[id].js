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
import ReactPlayer from "react-player";
import {
  buildMediaBindingOptions,
  applyMediaBindingToPayload,
  bindingKeyFromRecord,
} from "../../util/productImageBindings";
import UploadWithInlinePreview from "../../util/UploadWithInlinePreview";

const Default = ({ getData = {} }) => {
  const intl = useIntl();
  const [state, seTstate] = useState(getData && getData._id ? getData : {});
  const [displaySave, seTdisplaySave] = useState(true);
  const [saving, setSaving] = useState(false);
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

  const isAbsoluteUrl = (value) =>
    typeof value === "string" && /^https?:\/\//i.test(value);

  const resolveMediaSrc = (value) => {
    if (!value) return "";
    if (isAbsoluteUrl(value)) return value;
    return IMG_URL + value;
  };

  const [mediaBindingOptions, setMediaBindingOptions] = useState([
  ]);
  const [form] = Form.useForm();
  const rawRouteId = router.query?.id;
  const imageDocId =
    typeof rawRouteId === "string"
      ? rawRouteId
      : Array.isArray(rawRouteId)
        ? rawRouteId[0]
        : null;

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

  const listProductId = () => {
    const p = state.product_id;
    if (p && typeof p === "object" && p._id != null) return String(p._id);
    if (p != null && p !== "") return String(p);
    return "";
  };

  function getDataFc() {
    if (!imageDocId) return;
    axios.get(`${API_URL}/productimages/${imageDocId}`).then((response) => {
      const d = response.data;
      seTstate(d);
      const pid = d.product_id?._id ?? d.product_id;
      loadMediaBindingOptions(pid);
      const url = d.image ? resolveMediaSrc(d.image) : "";
      form.setFieldsValue({
        product_id: pid,
        order: d.order,
        title: d.title,
        mediaBinding: bindingKeyFromRecord(d),
        image:
          d.image && url
            ? [
                {
                  uid: "-1",
                  name: (d.image || "").split("/").pop() || "media",
                  status: "done",
                  url,
                },
              ]
            : [],
      });
    });
  }

  useEffect(() => {
    if (!router.isReady || !imageDocId) return;
    getDataFc();
  }, [router.isReady, imageDocId]);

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
    if (saving) return;
    try {
      const fileList = Array.isArray(Data?.image) ? Data.image : [];
      const first = fileList[0];
      const hasNewUpload = !!first?.originFileObj;

      setSaving(true);

      if (hasNewUpload) {
        if (state.image && !isAbsoluteUrl(state.image)) {
          axios.post(`${API_URL}/upload/deleteproductimage`, { path: state.image });
        }

        const imageFile = first.originFileObj;
        const formData = new FormData();
        formData.append("file", imageFile);
        formData.append("folder", "products");

        const dataImage = await axios.post(`${API_URL}/common-upload/single`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        Data["image"] = dataImage?.data?.file?.url || state.image;
        Data["mimeType"] = dataImage?.data?.file?.mimeType || imageFile.type;
      } else {
        // keep existing value (Upload gives a fileList even when unchanged)
        Data["image"] = state.image;
        Data["mimeType"] = state.mimeType;
      }

      applyMediaBindingToPayload(Data.mediaBinding || "", Data);
      delete Data.mediaBinding;

      const res = await axios.post(`${API_URL}/productimages/${imageDocId}`, Data);
      if (res.data.variant == "error") {
        message.error(
          intl.messages["app.pages.productimages.notUpdated"] + res.data.messagge,
        );
      } else {
        message.success(intl.messages["app.pages.productimages.updated"]);
        router.push("/productimages/list?id=" + listProductId());
      }
    } catch (err) {
      console.log(err);
      message.error("Upload failed. Please check file type/size (max 10 MB) and try again.");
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
        title={intl.messages["app.pages.productimages.update"]}
      >
        <Form
          {...formItemLayout}
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          scrollToFirstError
        >
          <Form.Item name="product_id" hidden>
            <Input type="hidden" />
          </Form.Item>
          <Form.Item label="Product">
            <Input
              readOnly
              value={
                typeof state.product_id === "object" && state.product_id?.productName
                  ? String(state.product_id.productName)
                  : ""
              }
            />
          </Form.Item>
          <Form.Item
            name="order"
            label={intl.messages["app.pages.common.order"]}
            initialValue={0}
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
          >
            <Input />
          </Form.Item>
          <Form.Item name="mediaBinding" label="Attach to">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Select variant"
              options={mediaBindingOptions}
              style={{ width: "100%" }}
            />
          </Form.Item>
          <div style={{textAlign: "center", paddingBottom:"10px"}}>
            <Text type="danger">allowed files: jpeg,png,jpg,gif, mp4</Text><br/>
            <Text type="danger">Maximum Size: image 10 MB, GIF 10 MB, video 10 MB</Text><br/>
            <Text type="danger">Recomended Size: 400 X 300</Text><br/>
            <Text type="secondary">Use Camera or Select file — images can be cropped, rotated, and resized before upload.</Text><br/>
          </div>
          <Form.Item
            name="image"
            label={intl.messages["app.pages.common.image"]}
            valuePropName="fileList"
            getValueFromEvent={(e) => (Array.isArray(e?.fileList) ? e.fileList : [])}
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
                return false; // upload on Save
              }}
              showUploadList={{
                showPreviewIcon: false,
                removeIcon: (
                  <DeleteOutlined onClick={() => seTdisplaySave(true)} />
                ),
              }}
            >
              <Button icon={<UploadOutlined />}>
                <IntlMessages id="app.pages.common.selectFile" />
              </Button>
            </UploadWithInlinePreview>
            
          </Form.Item>
          <Form.Item
            label={intl.messages["app.pages.common.uploatedImage"]}
          >
            {
              state.mimeType?.includes("video")?
                <ReactPlayer 
                  url={resolveMediaSrc(state.image)} 
                  width={200}
                />
              :
                <Image src={resolveMediaSrc(state.image)} width={200} />
            }
            
          </Form.Item>

          <Divider />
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
              <Button onClick={() => router.push("/productimages/list?id=" + listProductId())}>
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
  } else {
    const getData = await axios.get(API_URL + "/productimages/" + query.id, {
      headers: req ? { cookie: req.headers.cookie } : undefined,
    });
    const geTdataManipulate = getData.data;

    return {
      getData: geTdataManipulate,
      getProducts: [],
    };
  }
};

export default Default;
