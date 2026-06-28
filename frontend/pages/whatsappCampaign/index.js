import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Col,
  Empty,
  Form,
  Modal,
  Pagination,
  Row,
  Select,
  Spin,
  Typography,
  message,
  Tag,
  Collapse,
} from "antd";
import { SendOutlined } from "@ant-design/icons";
import axios from "axios";
import { API_URL } from "../../config/config";
import Date from "../../app/components/Date";

const { Text } = Typography;
const { Option } = Select;
const { Panel } = Collapse;

const CATEGORY_LABELS = {
  vip: "VIP",
  normal: "Normal",
  repeated: "Repeated (3+ orders)",
};

const TEMPLATE_VALUE_SEP = "\x1F";

export default function WhatsAppCampaignPage() {
  const [list, setList] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();

  const [categories, setCategories] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [selectedCategories, setSelectedCategories] = useState([]);

  const [templates, setTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fetchList = useCallback((nextPage = page, nextPageSize = pageSize) => {
    setLoading(true);
    axios
      .get(`${API_URL}/whatsapp-campaign`, {
        params: { page: nextPage, pageSize: nextPageSize },
      })
      .then((res) => {
        const rows = res.data?.success && Array.isArray(res.data.result)
          ? res.data.result
          : [];
        setList(rows);
        setTotal(typeof res.data?.total === "number" ? res.data.total : rows.length);
        setPage(typeof res.data?.page === "number" ? res.data.page : nextPage);
        setPageSize(
          typeof res.data?.pageSize === "number" ? res.data.pageSize : nextPageSize
        );
      })
      .catch(() => {
        message.error("Could not load campaign history");
        setList([]);
        setTotal(0);
      })
      .finally(() => setLoading(false));
  }, [page, pageSize]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const fetchCategories = useCallback(() => {
    setCategoryLoading(true);
    axios
      .get(`${API_URL}/whatsapp-campaign/categories`)
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data.categories)) {
          setCategories(res.data.categories);
        }
      })
      .catch(() => {
        setCategories([]);
      })
      .finally(() => setCategoryLoading(false));
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const fetchTemplates = useCallback(() => {
    setTemplatesLoading(true);
    axios
      .get(`${API_URL}/whatsapp/templates`)
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data.result)) {
          setTemplates(
            res.data.result.filter(
              (t) => t.status === "APPROVED" && t.isActive !== false
            )
          );
        }
      })
      .catch(() => {
        setTemplates([]);
      })
      .finally(() => setTemplatesLoading(false));
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const handleCategoryChange = useCallback((values) => {
    setSelectedCategories(values || []);
    form.setFieldsValue({ categoryFilters: values || [] });
  }, [form]);

  const openModal = () => {
    form.resetFields();
    setSelectedCategories([]);
    setModalOpen(true);
  };

  const onSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const rawSel = values.templateSelection || "";
      const sepIdx = rawSel.indexOf(TEMPLATE_VALUE_SEP);
      const templateName =
        sepIdx > 0 ? rawSel.slice(0, sepIdx) : rawSel.trim();
      const templateLanguage =
        sepIdx > 0 ? rawSel.slice(sepIdx + TEMPLATE_VALUE_SEP.length).trim() : "";

      const payload = {
        categoryFilters: values.categoryFilters || [],
        templateName,
        templateLanguage,
      };

      const res = await axios.post(
        `${API_URL}/whatsapp-campaign`,
        payload
      );

      if (res.data?.success) {
        const summary = res.data?.summary || {};
        message.success(
          `Campaign sent: ${summary.sent || 0} sent, ${summary.failed || 0} failed`
        );
        setModalOpen(false);
        setPage(1);
        fetchList(1, pageSize);
      } else {
        message.error(res.data?.message || "Send failed");
      }
    } catch (e) {
      if (e?.errorFields) return;
      message.error(e?.response?.data?.message || "Send failed");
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
            icon={<SendOutlined />}
            onClick={openModal}
          >
            Send WhatsApp
          </Button>
        </Col>
      </Row>

      <Card title="WhatsApp Campaign List" bordered={false} className="gx-card-sm">
        <Spin spinning={loading}>
          {list.length === 0 && !loading ? (
            <Empty description="No campaigns yet — use Send WhatsApp to create one" />
          ) : (
            <div className="wac-list imp-list">
              {list.map((item) => (
                <Card
                  key={item._id}
                  size="small"
                  className="wac-history-card"
                  bodyStyle={{ padding: "12px 16px" }}
                  style={{ marginBottom: 12 }}
                >
                  <Row align="middle" gutter={[16, 16]}>
                    <Col xs={24} sm={14} md={16}>
                      <Text strong style={{ display: "block", marginBottom: 8, fontSize: 15 }}>
                        {item.templateName || "hello_world"}
                        {item.templateLanguage
                          ? ` (${item.templateLanguage})`
                          : ""}
                      </Text>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                        <Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          {(item.categoryFilters || [])
                            .map((c) => CATEGORY_LABELS[c] || c)
                            .join(", ")}
                        </Text>
                        <Tag color="blue">Sent: {item.sentCount || 0}</Tag>
                        {item.failedCount > 0 && (
                          <Tag color="red">Failed: {item.failedCount || 0}</Tag>
                        )}
                      </div>
                    </Col>
                    <Col xs={24} sm={10} md={8} style={{ textAlign: "right" }}>
                      <Text strong>{item.totalRecipients || 0}</Text> recipients
                      <br />
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        <Date data={item.createdAt} />
                      </Text>
                    </Col>
                  </Row>
                  
                  {item.recipients && item.recipients.length > 0 && (
                    <Collapse style={{ marginTop: 12, border: "none" }}>
                      <Panel header={`View Recipients (${item.recipients.length})`} key="recipients">
                        <div style={{ maxHeight: 300, overflowY: "auto" }}>
                          {item.recipients.map((rec, idx) => (
                            <div key={idx} style={{ 
                              display: "flex", 
                              justifyContent: "space-between", 
                              padding: "8px 0", 
                              borderBottom: "1px solid #f0f0f0" 
                            }}>
                              <div>
                                <Text style={{ fontSize: 13 }}>{rec.phone}</Text>
                                {rec.errorMessage && (
                                  <div>
                                    <Text type="danger" style={{ fontSize: 11 }}>
                                      {rec.errorMessage}
                                    </Text>
                                  </div>
                                )}
                              </div>
                              <div>
                                <Tag color={
                                  rec.status === "sent" ? "green" : 
                                  rec.status === "failed" ? "red" : 
                                  rec.status === "delivered" ? "blue" : 
                                  rec.status === "read" ? "cyan" : "default"
                                }>
                                  {rec.status}
                                </Tag>
                                {rec.sentAt && (
                                  <Text type="secondary" style={{ fontSize: 11, marginLeft: 8 }}>
                                    <Date data={rec.sentAt} />
                                  </Text>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </Panel>
                    </Collapse>
                  )}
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
        title="New WhatsApp Campaign"
        visible={modalOpen}
        onCancel={() => !submitting && setModalOpen(false)}
        onOk={onSubmit}
        okText="Send"
        confirmLoading={submitting}
        width={800}
        destroyOnClose
      >
        <Spin spinning={submitting}>
          <Form form={form} layout="vertical">
            <Form.Item
              name="templateSelection"
              label="WhatsApp Template"
              rules={[{ required: true, message: "Select a template" }]}
            >
              <Select
                placeholder="Select template"
                loading={templatesLoading}
              >
                {templates.map((tpl) => (
                  <Option
                    key={`${tpl.name}-${tpl.language}`}
                    value={`${tpl.name}${TEMPLATE_VALUE_SEP}${tpl.language}`}
                  >
                    {tpl.name} ({tpl.language})
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item
              name="categoryFilters"
              label="Select Categories"
              rules={[{ required: true, message: "Select at least one category" }]}
            >
              <Spin spinning={categoryLoading}>
                <Select
                  mode="multiple"
                  placeholder="Select categories"
                  value={selectedCategories}
                  onChange={handleCategoryChange}
                  style={{ width: "100%" }}
                >
                  {categories.map((cat) => (
                    <Option key={cat.key} value={cat.key}>
                      {cat.label} ({cat.count})
                    </Option>
                  ))}
                </Select>
              </Spin>
            </Form.Item>
          </Form>
        </Spin>
      </Modal>
    </div>
  );
}