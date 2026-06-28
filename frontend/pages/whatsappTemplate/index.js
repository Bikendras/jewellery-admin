import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Spin,
  Tag,
  Typography,
  message,
  Popconfirm,
} from "antd";
import {
  PlusOutlined,
  SyncOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { API_URL } from "../../config/config";
import WhatsAppTemplatePreview from "../../app/components/WhatsAppTemplatePreview";

const getAuthHeaders = () => {
  // Try localStorage first (set after login)
  const token =
    localStorage.getItem("admin_jwt") ||
    localStorage.getItem("jwt_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("access_token_admin");

  return token ? { Authorization: `Bearer ${token}` } : {};
};

const { Text, Paragraph } = Typography;
const { TextArea } = Input;
const { Option } = Select;

function getTemplateBodyText(item) {
  if (item?.bodyText) return String(item.bodyText);
  const bodyComp = (item?.components || []).find((c) => c?.type === "BODY");
  return bodyComp?.text ? String(bodyComp.text) : "";
}

export default function WhatsAppTemplatePage() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();

  const fetchTemplates = useCallback((sync = false) => {
    setLoading(true);
    const url = sync
      ? `${API_URL}/whatsapp/templates?sync=true`
      : `${API_URL}/whatsapp/templates`;

    axios
      .get(url, {
        headers: getAuthHeaders(),
        withCredentials: true,
      })
      .then((res) => {
        const templates =
          res.data?.success && Array.isArray(res.data.result)
            ? res.data.result
            : [];
        setList(
          templates.filter(
            (t) => t?.status === "APPROVED" && t?.isActive !== false,
          ),
        );
      })
      .catch((err) => {
        if (err?.response?.status === 401) {
          message.error("Please login again");
        } else {
          message.error("Could not load templates");
        }
        setList([]);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const handleSync = () => {
    setSyncing(true);
    axios
      .post(`${API_URL}/whatsapp/templates/sync`, {}, { withCredentials: true })
      .then((res) => {
        if (res.data?.success) {
          const {
            totalFetched = 0,
            insertedCount = 0,
            updatedCount = 0,
            deactivatedCount = 0,
          } = res.data;
          console.log("Sync result:", res.data);
          message.success(
            `Sync completed`,
          );
          fetchTemplates();
        }
      })
      .catch((err) => {
        if (err?.response?.status === 401) {
          message.error("Please login again");
        } else {
          message.error(err?.response?.data?.message || "Sync failed");
        }
      })
      .finally(() => setSyncing(false));
  };

  const openModal = () => {
    form.resetFields();
    setModalOpen(true);
  };

  const openPreview = (item) => {
    setPreviewTemplate(item);
    setPreviewOpen(true);
  };

  const onSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const res = await axios.post(
        `${API_URL}/whatsapp/templates`,
        {
          name: values.name,
          category: values.category,
          language: values.language,
          bodyText: values.bodyText,
        },
        { withCredentials: true },
      );

      if (res.data?.success) {
        message.success("Template created successfully");
        setModalOpen(false);
        fetchTemplates();
      } else {
        message.error(res.data?.message || "Creation failed");
      }
    } catch (e) {
      if (e?.errorFields) return;
      if (e?.response?.status === 401) {
        message.error("Please login again");
      } else {
        message.error(e?.response?.data?.message || "Creation failed");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="gx-main-content">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        {/* <div>
          <Button
            type="primary imp-btn"
            icon={<PlusOutlined />}
            onClick={openModal}
          >
            Create Template
          </Button>
        </div> */}
        <Button
          icon={<SyncOutlined spin={syncing} />}
          onClick={handleSync}
          loading={syncing}
        >
          Sync from Meta
        </Button>
      </div>

      <Card title="WhatsApp Templates" bordered={false} className="gx-card-sm">
        <Spin spinning={loading}>
          {list.length === 0 && !loading ? (
            <Empty description="No templates yet — create one to get started" />
          ) : (
            <div className="wac-list imp-list">
              {list.map((item) => (
                <Card
                  key={item._id || `${item.name}-${item.language}`}
                  size="small"
                  className="wac-history-card"
                  bodyStyle={{ padding: 0 }}
                  style={{ marginBottom: 12 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "stretch",
                    }}
                  >
                    <div style={{ flex: 1, padding: "12px 16px" }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          marginBottom: 8,
                        }}
                      >
                        <FileTextOutlined />
                        <Text strong>{item.name}</Text>
                        <Tag color="green">Approved</Tag>
                      </div>
                      {getTemplateBodyText(item) && (
                        <Paragraph
                          ellipsis={{ rows: 2, expandable: true }}
                          style={{ marginBottom: 4 }}
                        >
                          {getTemplateBodyText(item)}
                        </Paragraph>
                      )}
                    </div>
                    {/* <button
                      type="button"
                      onClick={() => openPreview(item)}
                      style={{
                        // border: "none",
                        border: "3px solid #55bff9",
                        color: "#55bff9",
                        background: "#55bff9",
                        padding: "0 12px",
                        minWidth: 54,
                        alignSelf: "stretch",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 500,
                        cursor: "pointer",
                      }}
                    >
                      View
                    </button> */}
                    <Tag
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        marginBottom: 0,
                        marginRight: 0,
                        borderRadius: 0,
                        borderTopRightRadius: 4,
                        borderBottomRightRadius: 4,
                      }}
                      color="blue"
                      onClick={() => openPreview(item)}
                    >
                      Preview
                    </Tag>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Spin>
      </Card>

      <Modal
        title={`Template Preview${
          previewTemplate?.name ? `: ${previewTemplate.name}` : ""
        }`}
        visible={previewOpen}
        footer={null}
        onCancel={() => setPreviewOpen(false)}
        width={640}
        destroyOnClose
      >
        <WhatsAppTemplatePreview template={previewTemplate} />
        {/* <Text type="secondary" style={{ marginTop: 8, display: "block" }}>
          Variables are resolved from template examples; missing values show as
          placeholders.
        </Text> */}
      </Modal>

      {/* <Modal
        title="Create WhatsApp Template"
        visible={modalOpen}
        onCancel={() => !submitting && setModalOpen(false)}
        onOk={onSubmit}
        okText="Create"
        confirmLoading={submitting}
        width={700}
        destroyOnClose
      >
        <Spin spinning={submitting}>
          <Form
            form={form}
            layout="vertical"
            initialValues={{ language: "en_US", category: "MARKETING" }}
          >
            <Form.Item
              name="name"
              label="Template Name"
              rules={[
                { required: true, message: "Enter template name" },
                {
                  pattern: /^[a-z0-9_]+$/,
                  message: "Lowercase letters, numbers, and underscores only",
                },
              ]}
            >
              <Input placeholder="e.g. welcome_message" />
            </Form.Item>

            <Form.Item
              name="category"
              label="Category"
              rules={[{ required: true, message: "Select category" }]}
            >
              <Select placeholder="Select category">
                <Option value="MARKETING">Marketing</Option>
                <Option value="UTILITY">Utility</Option>
              </Select>
            </Form.Item>

            <Form.Item
              name="language"
              label="Language"
              rules={[{ required: true, message: "Select language" }]}
            >
              <Select placeholder="Select language">
                <Option value="en_US">English (US)</Option>
                <Option value="en_GB">English (GB)</Option>
                <Option value="hi">Hindi</Option>
                <Option value="es">Spanish</Option>
                <Option value="fr">French</Option>
                <Option value="ar">Arabic</Option>
              </Select>
            </Form.Item>

            <Form.Item
              name="bodyText"
              label="Message Body"
              rules={[
                { required: true, message: "Enter message body" },
                { max: 1024, message: "Max 1024 characters" },
              ]}
            >
              <TextArea
                rows={4}
                placeholder="Enter your message template body..."
                showCount
                maxLength={1024}
              />
            </Form.Item>
          </Form>
        </Spin>
      </Modal> */}
    </div>
  );
}
