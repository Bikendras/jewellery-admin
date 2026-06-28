import { useEffect, useState, useRef } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import { useRouter } from "next/router";
import { DeleteOutlined, UploadOutlined } from "@ant-design/icons";
import {
  Upload,
  Image,
  Button,
  Card,
  Spin,
  message,
  Divider,
  Form,
  Input,
} from "antd";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";
import {
  canViewHomeContents,
  canEditHomeContents,
  canDeleteHomeContents,
} from "../../../util/homeContentsPermissions";

const normUploadFileList = (e) => {
  if (Array.isArray(e)) return e;
  return e?.fileList;
};

const STORY_ALLOWED_MIMES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "image/avif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
];

const STORY_ALLOWED_EXT = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "svg",
  "avif",
  "mp4",
  "mov",
  "webm",
  "m4v",
]);

const isStoryMediaAllowed = (file) => {
  const t = (file.type || "").trim().toLowerCase();
  if (STORY_ALLOWED_MIMES.includes(t)) return true;
  const ext = (file.name || "").split(".").pop()?.toLowerCase() || "";
  const ambiguous =
    !t || t === "application/octet-stream" || t === "binary/octet-stream";
  return ambiguous && STORY_ALLOWED_EXT.has(ext);
};

const isLikelyVideoMediaUrl = (value) => {
  const u = String(value || "").toLowerCase();
  if (/\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(u)) return true;
  if (/\/video\/upload\//i.test(u)) return true;
  return false;
};

const Banner = ({ section, device }) => {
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
  const canDelete = canDeleteHomeContents(user);
  const [form] = Form.useForm();

  const router = useRouter();
  const storyFetchGen = useRef(0);
  const [storyLoading, setStoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const watchedMedia = Form.useWatch("media", form) || [];
  const storyPreviewUrlsRef = useRef(new Map());

  const getStoryPreviewSrc = (file) => {
    if (!file) return "";
    if (typeof file === "string") return resolveImageSrc(file);
    const url = file.url || file.thumbUrl;
    if (typeof url === "string" && url) return url;
    const origin = file.originFileObj || file.file?.originFileObj;
    if (origin) {
      const key = String(file.uid || origin.name || "file");
      const existing = storyPreviewUrlsRef.current.get(key);
      if (existing) return existing;
      try {
        const created = URL.createObjectURL(origin);
        storyPreviewUrlsRef.current.set(key, created);
        return created;
      } catch {
        return "";
      }
    }
    return "";
  };

  useEffect(() => {
    const map = storyPreviewUrlsRef.current;
    const live = new Set(
      (Array.isArray(watchedMedia) ? watchedMedia : []).map((f) =>
        String(f?.uid || f?.originFileObj?.name || "")
      )
    );
    for (const [k, v] of map.entries()) {
      if (!live.has(k)) {
        try {
          URL.revokeObjectURL(v);
        } catch {
          // ignore
        }
        map.delete(k);
      }
    }
    return () => {};
  }, [watchedMedia]);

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

  const getOriginFileFromImageField = (imageField) => {
    if (!imageField || typeof imageField === "string") return null;
    if (imageField.file?.originFileObj) return imageField.file.originFileObj;
    const list =
      imageField.fileList || (Array.isArray(imageField) ? imageField : null);
    if (Array.isArray(list) && list.length) {
      const f = list[list.length - 1];
      return f?.originFileObj || null;
    }
    return null;
  };

  const buildStoryFileListFromExisting = (data) => {
    const media = Array.isArray(data?.media) ? data.media : [];
    if (media.length) {
      return media
        .slice()
        .sort((a, b) => Number(a?.order ?? 0) - Number(b?.order ?? 0))
        .slice(0, 3)
        .map((m, idx) => {
          const img = String(m?.image || "").trim();
          const url = img ? resolveImageSrc(img) : "";
          return {
            uid: String(m?._id || `story-${idx}-${img.length}`),
            name: (img.split("/").pop() || `story-${idx + 1}`).slice(0, 120),
            status: "done",
            url,
            thumbUrl: url,
            _id: m?._id,
            order: m?.order ?? idx + 1,
            __existingPath: img,
          };
        })
        .filter((f) => f.url);
    }
    const legacy = String(data?.image || "").trim();
    if (legacy) {
      const url = resolveImageSrc(legacy);
      return [
        {
          uid: `legacy-story-${legacy.length}`,
          name: (legacy.split("/").pop() || "story").slice(0, 120),
          status: "done",
          url,
          thumbUrl: url,
          __existingPath: legacy,
        },
      ];
    }
    return [];
  };

  const getDataFc = () => {
    if (!device || !section) return;
    if (!canView) {
      message.error("You are not authorized to view Home Contents");
      return;
    }
    const gen = ++storyFetchGen.current;
    setStoryLoading(true);
    axios
      .get(`${API_URL}/homeslider/getBanner/${device}/${section}`)
      .then((response) => {
        if (gen !== storyFetchGen.current) return;
        const data = response.data;
        setState(data || {});
        if (!data) {
          setFields(null);
          return;
        }
        setFields(
          Object.entries(data)
            .filter(([name]) => name !== "image" && name !== "media")
            .map(([name, value]) => ({ name, value }))
        );
        // Set media file list separately to keep Upload stable.
        form.setFieldsValue({ media: buildStoryFileListFromExisting(data) });
      })
      .catch((err) => {
        if (gen !== storyFetchGen.current) return;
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
        if (gen === storyFetchGen.current) {
          setStoryLoading(false);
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
    const payload = {
      ...Data,
      created_user: { name: user.name, id: user.id },
      section,
      device: routeDevice,
    };

    const currentFileList = Array.isArray(Data.media) ? Data.media : [];
    if (currentFileList.length > 3) {
      message.error("You can upload maximum 3 images.");
      return;
    }

    setSaving(true);
    try {
      // Build new media payload (order 1..n) and delete removed old assets best-effort.
      const oldPaths = new Set(
        (Array.isArray(state?.media) ? state.media : [])
          .map((m) => String(m?.image || "").trim())
          .filter(Boolean)
      );
      if (state?.image) {
        oldPaths.add(String(state.image).trim());
      }

      try {
        if (deleteOnly && !canEdit) {
          const media = (Array.isArray(state?.media) ? state.media : [])
            .filter((m) =>
              (currentFileList || []).some(
                (f) => f?._id && String(f._id) === String(m._id)
              )
            )
            .map((m, idx) => ({
              _id: m._id,
              order: idx + 1,
              image: m.image,
            }));
          payload.media = media;
        } else {
          const media = [];
          const newPaths = new Set();

          for (let idx = 0; idx < currentFileList.length; idx++) {
            const f = currentFileList[idx];
            const order = idx + 1;
            const origin = f?.originFileObj || f?.originFileObj?.originFileObj;
            const existingUrl = f?.__existingPath || f?.url || f?.thumbUrl || "";

            let imagePath = "";
            if (origin) {
              if (!isStoryMediaAllowed(origin)) {
                message.error(
                  "Only image or video files are allowed (e.g. jpg, png, webp, svg, mp4, mov)."
                );
                return;
              }
              const formData = new FormData();
              formData.append("image", origin);
              formData.append("homeSection", "story");
              formData.append("device", routeDevice);
              const dataImage = await axios.post(
                `${API_URL}/upload/uploadBannerImage?homeSection=${encodeURIComponent(
                  "story"
                )}&device=${encodeURIComponent(routeDevice)}`,
                formData,
                { headers: { "Content-Type": "multipart/form-data" } }
              );
              const p = dataImage.data?.path;
              if (!p) {
                message.error("Upload did not return a media URL");
                return;
              }
              imagePath = String(p).trim().replace(/\\/g, "/");
            } else if (typeof existingUrl === "string" && existingUrl.trim()) {
              imagePath = String(existingUrl).trim();
            }

            if (!imagePath) continue;
            newPaths.add(imagePath);
            media.push({
              _id: f?._id,
              order,
              image: imagePath,
            });
          }

          // Delete removed images (best-effort).
          for (const old of oldPaths) {
            if (!newPaths.has(old)) {
              axios
                .post(`${API_URL}/upload/deleteBannerImage`, { path: old })
                .catch(() => {});
            }
          }

          payload.media = media;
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
        spinning={storyLoading}
        tip={intl.formatMessage({
          id: "app.pages.common.loadingList",
          defaultMessage: "Loading…",
        })}
      >
      <Card className="card" title={`Our Story`}>
        <Form
          {...formItemLayout}
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          fields={fields}
          scrollToFirstError
          initialValues={{ details: [""] }}
        >
          <Form.Item name="title" label="Heading">
            <Input readOnly={!canEdit} />
          </Form.Item>
          <Form.Item name="sub_title" label="Sub Heading">
            <Input readOnly={!canEdit} />
          </Form.Item>
          <Form.Item name="story" label="Story">
            <Input.TextArea rows={3} readOnly={!canEdit} />
          </Form.Item>
          <Form.Item
            name="media"
            label={intl.messages["app.pages.common.image"]}
            valuePropName="fileList"
            getValueFromEvent={normUploadFileList}
          >
            <Upload
              disabled={!canEdit}
              multiple
              maxCount={3}
              accept="image/jpeg,image/png,image/gif,image/webp,image/svg+xml,video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
              beforeUpload={(file) => {
                if (!isStoryMediaAllowed(file)) {
                  message.error(
                    "Only image or video files are allowed (e.g. jpg, png, webp, svg, mp4, mov)."
                  );
                  seTdisplaySave(false);
                  return Upload.LIST_IGNORE;
                }
                seTdisplaySave(true);
                return false;
              }}
              showUploadList={{
                showRemoveIcon: canEdit || canDelete,
              }}
              onRemove={() => {
                seTdisplaySave(true);
                if (!canEdit && canDelete) {
                  setTimeout(() => {
                    form
                      .validateFields()
                      .then((values) => onSubmit(values, { deleteOnly: true }))
                      .catch(() => {});
                  }, 0);
                }
                return true;
              }}
            >
              {canEdit ? (
                <Button icon={<UploadOutlined />}>
                  <IntlMessages id="app.pages.common.selectFile" />
                </Button>
              ) : null}
            </Upload>
          </Form.Item>
          <div style={{ textAlign: "center", paddingBottom: "10px" }}>
            <span style={{ color: "#ff4d4f" }}>
              Allowed: images (jpeg, png, gif, webp, svg) and video (mp4, mov,
              webm)
            </span>
            <br />
            <span style={{ color: "#ff4d4f" }}>
              Images: max ~200 KB recommended · Videos: larger files supported
              (server limit applies)
            </span>
            <br />
            <span style={{ color: "#ff4d4f" }}>
              Recommended image size: 100 × 80
            </span>
            <br />
          </div>
          {(Array.isArray(watchedMedia) ? watchedMedia : []).length > 0 && (
            <Form.Item
              label={intl.messages["app.pages.common.uploatedImage"]}
              colon={false}
            >
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                {(watchedMedia || [])
                  .slice(0, 3)
                  .map((f, idx) => {
                    const src = getStoryPreviewSrc(f);
                    if (!src) return null;
                    if (isLikelyVideoMediaUrl(src)) {
                      return (
                        <video
                          key={f.uid || idx}
                          src={src}
                          controls
                          style={{ width: 200, maxWidth: "100%", maxHeight: 240 }}
                        />
                      );
                    }
                    return (
                      <Image
                        key={f.uid || idx}
                        src={src}
                        width={200}
                        alt=""
                      />
                    );
                  })}
              </div>
            </Form.Item>
          )}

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

export default Banner;
