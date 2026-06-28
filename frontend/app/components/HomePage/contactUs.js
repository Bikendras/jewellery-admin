import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../../config/config";
import { Button, Card, Spin, message, Divider, Form, Input, Row, Col } from "antd";
import { useIntl } from "react-intl";
import {
  canViewHomeContents,
  canEditHomeContents,
} from "../../../util/homeContentsPermissions";

const Editor = dynamic(() => import("../Editor/index"), { ssr: false });

const CHANNEL = "web";

const DEFAULT_CONTENT_HTML = `<p>Whether you have a question about an order, need styling advice, or want to share feedback — we are here to help. Fill out the form and we will get back to you shortly.</p>
<ul>
<li>We typically reply within one business day.</li>
<li>For order updates, you can also check your account after signing in.</li>
</ul>`;

function mapPreviewUrl(placeName, address) {
  const q = [placeName, address].map((s) => String(s || "").trim()).filter(Boolean).join(", ");
  if (!q) return "";
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&hl=en&z=15&output=embed`;
}

const ContactUsAdmin = () => {
  const intl = useIntl();
  const { user } = useSelector(({ login }) => login);
  const canEdit = canEditHomeContents(user);
  const canView = canViewHomeContents(user);

  const [form] = Form.useForm();
  const fetchGen = useRef(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const contentHtml = Form.useWatch("contentHtml", form) || "";
  const placeName = Form.useWatch(["location", "placeName"], form);
  const address = Form.useWatch(["location", "address"], form);
  const previewUrl = mapPreviewUrl(placeName, address);

  const loadData = () => {
    if (!canView) return;
    const gen = ++fetchGen.current;
    setLoading(true);
    axios
      .get(`${API_URL}/contactpage/${CHANNEL}`)
      .then((res) => {
        if (gen !== fetchGen.current) return;
        const d = res.data || {};
        form.setFieldsValue({
          eyebrow: d.eyebrow || "Get in touch",
          title: d.title || "Contact us",
          contentHtml: d.contentHtml || DEFAULT_CONTENT_HTML,
          location: {
            placeName: d.location?.placeName || "",
            address: d.location?.address || "",
          },
        });
      })
      .catch((err) => {
        if (gen !== fetchGen.current) return;
        console.log(err);
        message.error("Failed to load contact page");
      })
      .finally(() => {
        if (gen === fetchGen.current) setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const onSubmit = (values) => {
    if (!canEdit) {
      message.error("You are not authorized to edit this page");
      return;
    }
    setSaving(true);
    axios
      .post(`${API_URL}/contactpage/${CHANNEL}`, {
        ...values,
        location: {
          placeName: values?.location?.placeName || "",
          address: values?.location?.address || "",
          latitude: null,
          longitude: null,
        },
        created_user: { name: user.name, id: user.id },
      })
      .then((res) => {
        if (res.data?.master === "error" || res.data?.variant === "error") {
          message.error(res.data?.messagge || "Save failed");
        } else {
          message.success("Contact page saved");
          loadData();
        }
      })
      .catch(() => message.error("Save failed"))
      .finally(() => setSaving(false));
  };

  if (!canView) {
    return (
      <div style={{ padding: 32, textAlign: "center", color: "#999" }}>
        You are not authorized to view this page.
      </div>
    );
  }

  return (
    <Spin spinning={loading}>
      <Card className="card" title="Contact Us Page (Web)">
        <Form
          form={form}
          layout="vertical"
          onFinish={onSubmit}
          initialValues={{
            eyebrow: "Get in touch",
            title: "Contact us",
            contentHtml: DEFAULT_CONTENT_HTML,
            location: {
              placeName: "",
              address: "",
            },
          }}
        >
          <Row gutter={24}>
            <Col xs={24} md={12}>
              <Form.Item
                name="eyebrow"
                label="Sub heading text"
                rules={[{ required: true, message: "Required" }]}
              >
                <Input placeholder="Get in touch" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="title"
                label="Page heading"
                rules={[{ required: true, message: "Required" }]}
              >
                <Input placeholder="Contact us" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="contentHtml"
            label="Page content (rich text)"
            rules={[{ required: true, message: "Please add content" }]}
          >
            <Editor form={form} fieldName="contentHtml" value={contentHtml} />
          </Form.Item>

          <Divider orientation="left">Store location (map on user site)</Divider>

          <Form.Item name={["location", "placeName"]} label="Location name">
            <Input placeholder="e.g. Mivoraa Showroom, Jaipur" />
          </Form.Item>

          <Form.Item name={["location", "address"]} label="Full address">
            <Input.TextArea
              rows={3}
              placeholder="Street, city, state, PIN — used for the map on the contact page"
            />
          </Form.Item>

          {previewUrl ? (
            <Form.Item label="Map preview">
              <div
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: 8,
                  overflow: "hidden",
                  maxWidth: 640,
                }}
              >
                <iframe
                  title="Map preview"
                  src={previewUrl}
                  width="100%"
                  height="280"
                  style={{ border: 0 }}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            </Form.Item>
          ) : (
            <p style={{ color: "#888", marginBottom: 16 }}>
              Enter location name or full address to preview the map.
            </p>
          )}

          <Divider />
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={saving} disabled={!canEdit}>
              Save
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </Spin>
  );
};

export default ContactUsAdmin;
