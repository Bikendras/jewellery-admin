import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Checkbox,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Pagination,
  Row,
  Spin,
  Tooltip,
  Typography,
  Upload,
  message,
} from "antd";
import { ShareAltOutlined, UploadOutlined } from "@ant-design/icons";
import axios from "axios";
import { API_URL } from "../../config/config";
import Date from "../../app/components/Date";

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

const PLATFORM_META = {
  facebook: {
    label: "Facebook",
    icon: "https://cdn.simpleicons.org/facebook/1877F2",
  },
  instagram: {
    label: "Instagram",
    icon: "https://cdn.simpleicons.org/instagram/E4405F",
  },
};

const IMAGE_MAX_BYTES = 10 * 1024 * 1024;

const PLATFORM_MEDIA_RULES = {
  instagram: {
    extensions: new Set(["jpg", "jpeg", "png"]),
    mimeTypes: new Set(["image/jpeg", "image/png"]),
  },
  facebook: {
    extensions: new Set(["jpg", "jpeg", "png", "gif"]),
    mimeTypes: new Set(["image/jpeg", "image/png", "image/gif"]),
  },
};

function getFileExtension(fileName = "") {
  const parts = String(fileName).split(".");
  return parts.length > 1 ? parts.pop().toLowerCase() : "";
}

function getFileKind(file = {}, extension = "") {
  const mimeType = String(file.type || "").toLowerCase();
  if (mimeType.startsWith("image/")) return "image";
  if (["jpg", "jpeg", "png", "gif"].includes(extension)) return "image";
  return "";
}

function validateMediaFileForPlatforms(file, selectedPlatforms = []) {
  if (!file) {
    return { isValid: false, error: "No file selected" };
  }

  const platforms = (selectedPlatforms || []).filter((key) =>
    Object.prototype.hasOwnProperty.call(PLATFORM_MEDIA_RULES, key),
  );
  if (platforms.length === 0) {
    return {
      isValid: false,
      error: "Select at least one platform before upload",
    };
  }

  const extension = getFileExtension(file.name);
  if (!extension) {
    return { isValid: false, error: "File extension is required" };
  }

  const mimeType = String(file.type || "").toLowerCase();
  if (!mimeType) {
    return { isValid: false, error: "MIME type is missing or invalid" };
  }

  const unsupportedBy = platforms.find((platformKey) => {
    const rules = PLATFORM_MEDIA_RULES[platformKey];
    return !rules.extensions.has(extension) || !rules.mimeTypes.has(mimeType);
  });
  if (unsupportedBy) {
    const name = PLATFORM_META[unsupportedBy]?.label || unsupportedBy;
    return {
      isValid: false,
      error: `Unsupported file type for ${name}. Selected file must match allowed extension and MIME type.`,
    };
  }

  const kind = getFileKind(file, extension);
  if (!kind) {
    return { isValid: false, error: "Unsupported file format" };
  }

  if (kind === "image" && file.size > IMAGE_MAX_BYTES) {
    return {
      isValid: false,
      error: `Image size must be ${IMAGE_MAX_BYTES / 1024}KB or less`,
    };
  }

  return { isValid: true };
}

function PlatformIcons({ platforms }) {
  const order = ["facebook", "instagram"];
  const visible = order.filter((key) => platforms?.[key]?.selected);
  if (visible.length === 0) return null;
  return (
    <div className="smc-platform-row">
      {visible.map((key) => {
        const meta = PLATFORM_META[key];
        const state = platforms?.[key] || {};
        const status =
          state.status || (state.verified ? "published" : "pending");
        const active = status === "published";
        const failed = status === "failed";
        const partial = !active && !failed;
        const tooltipMessage =
          status === "published"
            ? `${meta.label}: published`
            : status === "failed"
            ? `${meta.label}: failed${
                state.errorMessage ? ` (${state.errorMessage})` : ""
              }`
            : status === "skipped"
            ? `${meta.label}: not published`
            : `${meta.label}: pending`;
        return (
          <Tooltip key={key} title={tooltipMessage}>
            <span
              className={`smc-platform-badge ${
                active ? "smc-platform-badge--on" : ""
              } ${partial ? "smc-platform-badge--pending" : ""} ${
                failed ? "smc-platform-badge--failed" : ""
              }`}
            >
              <img src={meta.icon} alt="" width={22} height={22} />
            </span>
          </Tooltip>
        );
      })}
      <style jsx>{`
        .smc-platform-row {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }
        .smc-platform-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: #f5f5f5;
          border: 1px solid #e8e8e8;
          opacity: 0.35;
          transition: opacity 0.2s, box-shadow 0.2s, transform 0.2s;
        }
        .smc-platform-badge img {
          display: block;
        }
        .smc-platform-badge--on {
          opacity: 1;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
          border-color: #d9d9d9;
        }
        .smc-platform-badge--pending {
          opacity: 0.65;
        }
        .smc-platform-badge--failed {
          opacity: 0.95;
          background: #fff2f0;
          border-color: #ffccc7;
        }
      `}</style>
    </div>
  );
}

export default function SocialMediaCampaignPage() {
  const [list, setList] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();
  const [imageUrl, setImageUrl] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [uploadingImage, setUploadingImage] = useState(false);
  const platformLabelByKey = useMemo(
    () => ({
      facebook: "Facebook",
      instagram: "Instagram",
    }),
    [],
  );

  const fetchList = useCallback(
    (nextPage = page, nextPageSize = pageSize) => {
      setLoading(true);
      axios
        .get(`${API_URL}/socialmediacampaign`, {
          params: { page: nextPage, pageSize: nextPageSize },
        })
        .then((res) => {
          const rows =
            res.data?.success && Array.isArray(res.data.result)
              ? res.data.result
              : [];
          setList(rows);
          setTotal(
            typeof res.data?.total === "number" ? res.data.total : rows.length,
          );
          setPage(
            typeof res.data?.page === "number" ? res.data.page : nextPage,
          );
          setPageSize(
            typeof res.data?.pageSize === "number"
              ? res.data.pageSize
              : nextPageSize,
          );
        })
        .catch(() => {
          message.error("Could not load campaign history");
          setList([]);
          setTotal(0);
        })
        .finally(() => setLoading(false));
    },
    [page, pageSize],
  );

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openModal = () => {
    form.resetFields();
    setImageUrl("");
    setModalOpen(true);
  };

  const uploadImage = async ({ file, onSuccess, onError }) => {
    const selectedPlatforms = form.getFieldValue("platforms") || [];
    const validation = validateMediaFileForPlatforms(file, selectedPlatforms);
    if (!validation.isValid) {
      message.error(validation.error || "Invalid file");
      onError(new Error(validation.error || "Invalid file"));
      return;
    }

    const formData = new FormData();
    formData.append("image", file);
    setUploadingImage(true);
    try {
      const res = await axios.post(
        `${API_URL}/upload/uploadCategoryImage`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      const path = res.data?.path;
      if (path) {
        setImageUrl(path);
        message.success("Image uploaded");
        onSuccess(res.data, file);
      } else {
        throw new Error("No image URL returned");
      }
    } catch (e) {
      message.error("Image upload failed");
      onError(e);
    } finally {
      setUploadingImage(false);
    }
  };

  const onSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const payload = {
        description: values.description,
        image: imageUrl || "",
        facebook: values.platforms?.includes("facebook"),
        instagram: values.platforms?.includes("instagram"),
        whatsapp: false,
      };
      if (payload.instagram && !payload.image) {
        message.error("Instagram requires an image");
        return;
      }
      const res = await axios.post(
        `${API_URL}/socialmediacampaign/add`,
        payload,
      );
      if (res.data?.success) {
        const selected = (values.platforms || []).filter(Boolean);
        const publishSummary = res.data?.publishSummary || {};
        const failedSelected = selected.filter(
          (key) => publishSummary?.[key]?.status !== "published",
        );
        if (failedSelected.length === 0) {
          message.success("Campaign published successfully");
        } else {
          const text = failedSelected
            .map((key) => {
              const label = platformLabelByKey[key] || key;
              const errorText = publishSummary?.[key]?.errorMessage || "";
              return errorText ? `${label} (${errorText})` : label;
            })
            .join(", ");
          message.warning(
            `Campaign saved with partial publish result: ${text}`,
          );
        }
        setModalOpen(false);
        setPage(1);
        fetchList(1, pageSize);
      } else {
        message.error(res.data?.messagge || "Save failed");
      }
    } catch (e) {
      if (e?.errorFields) return;
      message.error(e?.response?.data?.messagge || "Save failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="gx-main-content">
      <Row justify="start" align="middle" style={{ marginBottom: 12 }}>
        <Col>
          <Button
            type="primary imp-btn"
            icon={<ShareAltOutlined />}
            onClick={openModal}
          >
            Share post
          </Button>
        </Col>
      </Row>

      <Card
        title="Social Media Campaign List"
        bordered={false}
        className="gx-card-sm"
      >
        <Spin spinning={loading}>
          {list.length === 0 && !loading ? (
            <Empty description="No campaigns yet — use Share post to create one" />
          ) : (
            <div className="smc-list imp-list">
              {list.map((item) => (
                <Card
                  key={item._id}
                  size="small"
                  className="smc-history-card"
                  bodyStyle={{ padding: "12px 16px" }}
                >
                  <Row align="middle" gutter={[16, 16]}>
                    <Col xs={24} sm={6} md={5}>
                      <div className="smc-thumb-wrap">
                        {item.image ? (
                          <img src={item.image} alt="" className="smc-thumb" />
                        ) : (
                          <div className="smc-thumb smc-thumb--placeholder">
                            No image
                          </div>
                        )}
                      </div>
                    </Col>
                    <Col xs={24} sm={12} md={14}>
                      <Paragraph
                        ellipsis={{ rows: 3, expandable: true }}
                        style={{ marginBottom: 8 }}
                      >
                        {item.description}
                      </Paragraph>
                      <Text
                        type="secondary"
                        style={{
                          fontSize: 12,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <i
                          className="icon icon-social"
                          style={{ fontSize: 14, lineHeight: 1, opacity: 0.85 }}
                          aria-hidden
                        />
                        <span>
                          Created <Date data={item.createdAt} />
                        </span>
                      </Text>
                    </Col>
                    <Col xs={24} sm={6} md={5} style={{ textAlign: "right" }}>
                      <PlatformIcons platforms={item.platforms} />
                    </Col>
                  </Row>
                </Card>
              ))}

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginTop: 16,
                }}
              >
                <Pagination
                  current={page}
                  pageSize={pageSize}
                  total={total}
                  showSizeChanger
                  pageSizeOptions={["10", "20", "50", "100"]}
                  onChange={(nextPage, nextSize) => {
                    const safeSize =
                      typeof nextSize === "number" ? nextSize : pageSize;
                    setPage(nextPage);
                    setPageSize(safeSize);
                    fetchList(nextPage, safeSize);
                  }}
                />
              </div>
            </div>
          )}
        </Spin>
      </Card>

      <Modal
        title="New social media broadcast"
        visible={modalOpen}
        onCancel={() => !submitting && !uploadingImage && setModalOpen(false)}
        onOk={onSubmit}
        okText="Publish"
        confirmLoading={submitting || uploadingImage}
        width={560}
        destroyOnClose
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ platforms: ["facebook", "instagram"] }}
        >
          <Form.Item
            name="description"
            label="Description / caption"
            rules={[
              { required: true, message: "Enter post text" },
              { max: 500, message: "Max 500 characters" },
            ]}
          >
            <TextArea
              rows={4}
              placeholder="Write the post content…"
              showCount
              maxLength={500}
            />
          </Form.Item>
          <Form.Item label="Image (optional)">
            <Upload
              maxCount={1}
              accept=".jpg,.jpeg,.png,.gif,image/jpeg,image/png,image/gif"
              listType="picture"
              beforeUpload={(file) => {
                const selectedPlatforms = form.getFieldValue("platforms") || [];
                const validation = validateMediaFileForPlatforms(
                  file,
                  selectedPlatforms,
                );
                if (!validation.isValid) {
                  message.error(validation.error || "Invalid file");
                  return Upload.LIST_IGNORE;
                }
                return true;
              }}
              customRequest={uploadImage}
              onRemove={() => setImageUrl("")}
            >
              <Button icon={<UploadOutlined />}>Upload image</Button>
            </Upload>
            {imageUrl ? (
              <div style={{ marginTop: 8 }}>
                <img
                  src={imageUrl}
                  alt=""
                  style={{ maxWidth: "100%", maxHeight: 120, borderRadius: 8 }}
                />
              </div>
            ) : null}
          </Form.Item>
          <Form.Item
            name="platforms"
            label="Share to"
            rules={[
              {
                validator: (_, v) =>
                  v && v.length > 0
                    ? Promise.resolve()
                    : Promise.reject(new Error("Pick at least one platform")),
              },
            ]}
          >
            <Checkbox.Group>
              {["facebook", "instagram"].map((key) => {
                const meta = PLATFORM_META[key];

                return (
                  <Checkbox key={key} value={key}>
                    <img
                      src={meta.icon}
                      alt={meta.label}
                      style={{ width: 16, marginRight: 6 }}
                    />
                    {meta.label}
                  </Checkbox>
                );
              })}
            </Checkbox.Group>
          </Form.Item>
        </Form>
      </Modal>

      <style jsx>{`
        .smc-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .smc-history-card {
          border-radius: 12px;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
        }
        .smc-thumb-wrap {
          display: flex;
          justify-content: center;
        }
        .smc-thumb {
          width: 100%;
          max-width: 100px;
          aspect-ratio: 1;
          object-fit: cover;
          border-radius: 10px;
          border: 1px solid #f0f0f0;
        }
        .smc-thumb--placeholder {
          display: flex;
          align-items: center;
          justify-content: center;
          background: #fafafa;
          color: #bfbfbf;
          font-size: 12px;
          text-align: center;
          padding: 8px;
        }

        /* Share-to icon selector (no checkbox UI, only icons) */
        :global(.smc-platform-picker) {
          display: flex;
          flex-wrap: wrap;
          gap: 14px;
          align-items: center;
        }
        :global(.smc-platform-picker .ant-checkbox) {
          display: none;
        }
        :global(.smc-platform-picker .ant-checkbox-wrapper) {
          margin-left: 0;
          padding: 0;
        }
        :global(.smc-platform-picker .ant-checkbox + span) {
          padding: 0;
        }
        :global(.smc-platform-picker__badge) {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: #fff;
          border: 1px solid #e8e8e8;
          opacity: 0.45;
          box-shadow: none;
          transition: background 0.2s, border-color 0.2s, opacity 0.2s,
            box-shadow 0.2s, transform 0.2s;
        }
        :global(.smc-platform-picker__item:hover .smc-platform-picker__badge) {
          opacity: 0.85;
          transform: translateY(-1px);
        }
        :global(
            .smc-platform-picker__item.ant-checkbox-wrapper-checked
              .smc-platform-picker__badge
          ) {
          opacity: 1;
          background: #e6f7ff;
          border-color: #91d5ff;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);
        }
      `}</style>
    </div>
  );
}
