import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import { MAX_IMAGE_UPLOAD_BYTES, MAX_IMAGE_UPLOAD_LABEL } from "../../../util/uploadLimits";
import {
  Button,
  Card,
  Spin,
  message,
  Divider,
  Form,
  Input,
  Tabs,
  Upload,
  Image,
  Row,
  Col,
} from "antd";
import { UploadOutlined, PlusOutlined, DeleteOutlined } from "@ant-design/icons";
import {
  canViewHomeContents,
  canEditHomeContents,
} from "../../../util/homeContentsPermissions";

const Editor = dynamic(() => import("../Editor/index"), { ssr: false });

const CHANNEL = "web";

const DEFAULT_FORM = {
  hero: {
    backgroundImage: "/images/new/about.webp",
    eyebrow: "Crafting Timeless Treasures",
    titleBefore: "We're on a mission to",
    titleHighlight: "redefine luxury",
    description:
      "At Jewels, we curate exceptional pieces that tell your personal story, blending contemporary design with timeless craftsmanship, and elevate every moment of your life.",
  },
  timeline: [
    {
      year: "2000",
      title: "The Birth of the Brand",
      description:
        "The fashion brand was founded with a mission to bring a fresh perspective to the industry, blending creativity with practicality.",
      image: "/images/new/login.webp",
      order: 0,
    },
    {
      year: "2005",
      title: "Expanding Craftsmanship",
      description:
        "We expanded our craftsmanship techniques, introducing new materials and modern production approaches.",
      image: "/images/timeline-2.jpg",
      order: 1,
    },
    {
      year: "2010",
      title: "Global Recognition",
      description:
        "Our designs gained global recognition, featured in top fashion platforms and worn by influential personalities.",
      image: "/images/timeline-3.jpg",
      order: 2,
    },
    {
      year: "2015",
      title: "Innovation & Design",
      description:
        "We embraced innovation, blending technology with traditional artistry.",
      image: "/images/timeline-4.jpg",
      order: 3,
    },
    {
      year: "2020",
      title: "Modern Luxury Era",
      description:
        "We stepped into a new era of modern luxury, redefining elegance for the digital age.",
      image: "/images/timeline-5.jpg",
      order: 4,
    },
  ],
  vision: {
    label: "OUR VISION",
    heading: "Illuminating\nPersonal Narratives\nThrough Jewelry",
    linkText: "LEARN MORE",
    linkUrl: "",
    centerImage: "/images/new/girl.jpg",
    rightTitle: "Where Artistry",
    rightDescription:
      "Luminous Jewels doesn't just create jewelry we craft personal narratives, emotional landscapes, and timeless memories.",
    featuresHeading: "Personal Expression",
    features: [
      { title: "Quality", description: "Uncompromising standards" },
      { title: "Innovation", description: "Continuous exploration" },
      { title: "Authenticity", description: "Transparent approach" },
    ],
  },
  marquee: {
    items: [
      "Sustainable Elegance",
      "Artistic Craftsmanship",
      "Timeless Design",
      "Modern Luxury",
    ],
  },
  coreValues: {
    mainImage: "/images/home/women.jpg",
    floatingImage: "/images/new/c4.webp",
    badgeText: "JEWELRY IS A POWERFUL TOOL",
    title: "Core Values",
    descriptionHtml:
      "<p>We believe that jewelry should be a reflection of your personal journey, and accompany you through every twist and turn.</p>",
    linkText: "CONTACT US",
    linkUrl: "/contact",
  },
  cta: {
    imageTopLeft: "/images/shop/promo.webp",
    imageTopRight: "/images/home/collection2.png",
    imageBottomRight: "/images/home/exclusive2.png",
    imageBottomLeft: "/images/new/c2.webp",
    eyebrow: "SOLID GOLD AND DIAMONDS",
    title: "Our Jewelry Better for Everyone",
    description:
      "We never want to waste a scrap of precious metal. Our pieces are handcrafted from recycled materials.",
    buttonText: "SHOP ALL JEWELRY",
    buttonUrl: "/shop",
  },
};

function resolvePreviewSrc(value) {
  if (!value) return "";
  const v = String(value).trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith("//")) return `https:${v}`;
  const base = String(IMG_URL || "").replace(/\/$/, "");
  return base ? `${base}${v.startsWith("/") ? v : `/${v}`}` : v;
}

async function uploadAboutImage(file) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", "about");
  const res = await axios.post(`${API_URL}/common-upload/single`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  const url = res?.data?.file?.url;
  if (!url || res?.data?.success === false) {
    throw new Error(res?.data?.message || "Upload failed");
  }
  return url;
}

function ImageUrlField({ label, name, form, disabled }) {
  const value = Form.useWatch(name, form);
  const src = resolvePreviewSrc(value);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (file) => {
    if (!file || uploading || disabled) return;
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      message.error(`Image must be under ${MAX_IMAGE_UPLOAD_LABEL}`);
      return;
    }
    setUploading(true);
    try {
      const url = await uploadAboutImage(file);
      form.setFieldValue(name, url);
      message.success("Image uploaded — save the page to persist");
    } catch {
      message.error("Image upload failed. Check file type/size and try again.");
    } finally {
      setUploading(false);
    }
  };
  return (
    <Form.Item label={label}>
      <Form.Item name={name} hidden>
        <Input />
      </Form.Item>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <Upload
          accept="image/jpeg,image/png,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp"
          showUploadList={false}
          beforeUpload={() => false}
          disabled={disabled || uploading}
          onChange={({ file }) => {
            const origin = file?.originFileObj || file;
            if (!origin) return;
            void handleUpload(origin);
          }}
        >
          <Button
            icon={<UploadOutlined />}
            disabled={disabled || uploading}
            loading={uploading}
          >
            Upload image
          </Button>
        </Upload>
        {src ? (
          <Image src={src} alt="" width={120} height={80} style={{ objectFit: "cover" }} />
        ) : null}
      </div>
    </Form.Item>
  );
}

const AboutUsAdmin = () => {
  const { user } = useSelector(({ login }) => login);
  const canEdit = canEditHomeContents(user);
  const canView = canViewHomeContents(user);

  const [form] = Form.useForm();
  const fetchGen = useRef(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("hero");
  const coreHtml = Form.useWatch(["coreValues", "descriptionHtml"], form) || "";

  const loadData = () => {
    if (!canView) return;
    const gen = ++fetchGen.current;
    setLoading(true);
    axios
      .get(`${API_URL}/aboutpage/${CHANNEL}`)
      .then((res) => {
        if (gen !== fetchGen.current) return;
        const d = res.data || {};
        form.setFieldsValue({
          hero: { ...DEFAULT_FORM.hero, ...(d.hero || {}) },
          timeline:
            Array.isArray(d.timeline) && d.timeline.length
              ? d.timeline
              : DEFAULT_FORM.timeline,
          vision: { ...DEFAULT_FORM.vision, ...(d.vision || {}) },
          marquee: {
            items:
              Array.isArray(d.marquee?.items) && d.marquee.items.length
                ? d.marquee.items
                : DEFAULT_FORM.marquee.items,
          },
          coreValues: { ...DEFAULT_FORM.coreValues, ...(d.coreValues || {}) },
          cta: { ...DEFAULT_FORM.cta, ...(d.cta || {}) },
        });
      })
      .catch(() => message.error("Failed to load About page"))
      .finally(() => {
        if (gen === fetchGen.current) setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const onSubmit = () => {
    if (!canEdit) {
      message.error("You are not authorized to edit this page");
      return;
    }
    const values = form.getFieldsValue();
    const timeline = (values.timeline || []).map((item, index) => ({
      ...item,
      order: index,
    }));
    setSaving(true);
    axios
      .post(`${API_URL}/aboutpage/${CHANNEL}`, {
        ...values,
        timeline,
        sectionKey: activeTab,
        created_user: { name: user.name, id: user.id },
      })
      .then((res) => {
        if (res.data?.master === "error" || res.data?.variant === "error") {
          message.error(res.data?.messagge || "Save failed");
        } else {
          message.success("About page saved");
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

  const tabItems = [
    {
      key: "hero",
      label: "1. Hero banner",
      forceRender: true,
      children: (
        <>
          <ImageUrlField
            label="Background image"
            name={["hero", "backgroundImage"]}
            form={form}
            disabled={!canEdit}
          />
          <Form.Item name={["hero", "eyebrow"]} label="Top label">
            <Input placeholder="Crafting Timeless Treasures" disabled={!canEdit} />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name={["hero", "titleBefore"]} label="Heading (before highlight)">
                <Input placeholder="We're on a mission to" disabled={!canEdit} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name={["hero", "titleHighlight"]} label="Highlighted text (underlined)">
                <Input placeholder="redefine luxury" disabled={!canEdit} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name={["hero", "description"]} label="Description">
            <Input.TextArea rows={4} disabled={!canEdit} />
          </Form.Item>
        </>
      ),
    },
    {
      key: "timeline",
      label: "2. Timeline",
      forceRender: true,
      children: (
        <Form.List name="timeline">
          {(fields, { add, remove }) => (
            <>
              {fields.map(({ key, name, ...rest }) => (
                <Card
                  key={key}
                  size="small"
                  style={{ marginBottom: 16 }}
                  title={`Timeline entry ${name + 1}`}
                  extra={
                    canEdit ? (
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={() => remove(name)}
                      />
                    ) : null
                  }
                >
                  <Row gutter={12}>
                    <Col span={6}>
                      <Form.Item
                        {...rest}
                        name={[name, "year"]}
                        label="Year"
                        rules={[{ required: true, message: "Year required" }]}
                      >
                        <Input placeholder="2000" disabled={!canEdit} />
                      </Form.Item>
                    </Col>
                    <Col span={18}>
                      <Form.Item {...rest} name={[name, "title"]} label="Title">
                        <Input disabled={!canEdit} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item {...rest} name={[name, "description"]} label="Description">
                    <Input.TextArea rows={3} disabled={!canEdit} />
                  </Form.Item>
                  <ImageUrlField
                    label="Image"
                    name={["timeline", name, "image"]}
                    form={form}
                    disabled={!canEdit}
                  />
                </Card>
              ))}
              {canEdit ? (
                <Button type="dashed" onClick={() => add({ year: "", title: "", description: "", image: "" })} icon={<PlusOutlined />} block>
                  Add timeline year
                </Button>
              ) : null}
            </>
          )}
        </Form.List>
      ),
    },
    {
      key: "vision",
      label: "3. Vision",
      forceRender: true,
      children: (
        <>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name={["vision", "label"]} label="Left label">
                <Input disabled={!canEdit} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name={["vision", "linkText"]} label="Link text">
                <Input disabled={!canEdit} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name={["vision", "linkUrl"]} label="Link URL (optional)">
                <Input placeholder="/shop" disabled={!canEdit} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name={["vision", "heading"]}
            label="Left heading (use Enter for new lines)"
          >
            <Input.TextArea rows={3} disabled={!canEdit} />
          </Form.Item>
          <ImageUrlField
            label="Center image"
            name={["vision", "centerImage"]}
            form={form}
            disabled={!canEdit}
          />
          <Form.Item name={["vision", "rightTitle"]} label="Right title">
            <Input disabled={!canEdit} />
          </Form.Item>
          <Form.Item name={["vision", "rightDescription"]} label="Right description">
            <Input.TextArea rows={3} disabled={!canEdit} />
          </Form.Item>
          <Form.Item name={["vision", "featuresHeading"]} label="Features heading">
            <Input disabled={!canEdit} />
          </Form.Item>
          <Form.List name={["vision", "features"]}>
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...rest }) => (
                  <Row key={key} gutter={8} align="middle" style={{ marginBottom: 8 }}>
                    <Col span={10}>
                      <Form.Item {...rest} name={[name, "title"]} label="Title" style={{ marginBottom: 0 }}>
                        <Input disabled={!canEdit} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item {...rest} name={[name, "description"]} label="Text" style={{ marginBottom: 0 }}>
                        <Input disabled={!canEdit} />
                      </Form.Item>
                    </Col>
                    <Col span={2}>
                      {canEdit ? (
                        <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(name)} />
                      ) : null}
                    </Col>
                  </Row>
                ))}
                {canEdit ? (
                  <Button type="dashed" onClick={() => add({ title: "", description: "" })} icon={<PlusOutlined />}>
                    Add feature bullet
                  </Button>
                ) : null}
              </>
            )}
          </Form.List>
        </>
      ),
    },
    {
      key: "marquee",
      label: "4. Scrolling text",
      forceRender: true,
      children: (
        <Form.List name={["marquee", "items"]}>
          {(fields, { add, remove }) => (
            <>
              {fields.map(({ key, name, ...rest }) => (
                <Row key={key} gutter={8} style={{ marginBottom: 8 }}>
                  <Col flex="auto">
                    <Form.Item {...rest} name={name} style={{ marginBottom: 0 }}>
                      <Input placeholder="e.g. Timeless Design" disabled={!canEdit} />
                    </Form.Item>
                  </Col>
                  <Col>
                    {canEdit ? (
                      <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(name)} />
                    ) : null}
                  </Col>
                </Row>
              ))}
              {canEdit ? (
                <Button type="dashed" onClick={() => add("")} icon={<PlusOutlined />} block>
                  Add marquee phrase
                </Button>
              ) : null}
            </>
          )}
        </Form.List>
      ),
    },
    {
      key: "core",
      label: "5. Core values",
      forceRender: true,
      children: (
        <>
          <ImageUrlField label="Main image" name={["coreValues", "mainImage"]} form={form} disabled={!canEdit} />
          <ImageUrlField label="Floating small image" name={["coreValues", "floatingImage"]} form={form} disabled={!canEdit} />
          <Form.Item name={["coreValues", "badgeText"]} label="Circular badge text">
            <Input disabled={!canEdit} />
          </Form.Item>
          <Form.Item name={["coreValues", "title"]} label="Section title">
            <Input disabled={!canEdit} />
          </Form.Item>
          <Form.Item name={["coreValues", "descriptionHtml"]} label="Description (rich text)">
            <Editor form={form} fieldName={["coreValues", "descriptionHtml"]} value={coreHtml} />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name={["coreValues", "linkText"]} label="Button text">
                <Input disabled={!canEdit} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name={["coreValues", "linkUrl"]} label="Button link">
                <Input placeholder="/contact" disabled={!canEdit} />
              </Form.Item>
            </Col>
          </Row>
        </>
      ),
    },
    {
      key: "cta",
      label: "6. Shop CTA",
      forceRender: true,
      children: (
        <>
          <Row gutter={16}>
            <Col span={12}>
              <ImageUrlField label="Top-left image" name={["cta", "imageTopLeft"]} form={form} disabled={!canEdit} />
            </Col>
            <Col span={12}>
              <ImageUrlField label="Top-right image" name={["cta", "imageTopRight"]} form={form} disabled={!canEdit} />
            </Col>
            <Col span={12}>
              <ImageUrlField label="Bottom-left image" name={["cta", "imageBottomLeft"]} form={form} disabled={!canEdit} />
            </Col>
            <Col span={12}>
              <ImageUrlField label="Bottom-right image" name={["cta", "imageBottomRight"]} form={form} disabled={!canEdit} />
            </Col>
          </Row>
          <Form.Item name={["cta", "eyebrow"]} label="Top label">
            <Input disabled={!canEdit} />
          </Form.Item>
          <Form.Item name={["cta", "title"]} label="Heading">
            <Input disabled={!canEdit} />
          </Form.Item>
          <Form.Item name={["cta", "description"]} label="Description">
            <Input.TextArea rows={3} disabled={!canEdit} />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name={["cta", "buttonText"]} label="Button text">
                <Input disabled={!canEdit} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name={["cta", "buttonUrl"]} label="Button link">
                <Input placeholder="/shop" disabled={!canEdit} />
              </Form.Item>
            </Col>
          </Row>
        </>
      ),
    },
  ];

  return (
    <Spin spinning={loading}>
      <Card className="card" title="About Us Page (Web)">
        <p style={{ color: "#666", marginBottom: 16 }}>
          Manage all sections shown on the storefront About page. Use the tabs below — each matches one part of the user site layout.
        </p>
        <Form form={form} layout="vertical" onFinish={onSubmit} initialValues={DEFAULT_FORM}>
          <Tabs
            items={tabItems}
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key)}
          />
          <Divider />
          <Button type="primary" htmlType="submit" loading={saving} disabled={!canEdit}>
            Save entire About page
          </Button>
        </Form>
      </Card>
    </Spin>
  );
};

export default AboutUsAdmin;
