import { useEffect, useState, useRef, useCallback } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import { useRouter } from "next/router";
import { DeleteOutlined, PlusOutlined, CheckOutlined, CloseOutlined, UploadOutlined } from "@ant-design/icons";

import {
  Upload,
  Image,
  Switch,
  Space,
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
  Typography,
  Select 
} from "antd";
const { Title, Text } = Typography;
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";
import {
  canViewHomeContents,
  canEditHomeContents,
  canAddHomeContents,
  canDeleteHomeContents,
} from "../../../util/homeContentsPermissions";

import WebSections from "../../../config/homepage";

const normUploadFileList = (e) => {
  if (Array.isArray(e)) return e;
  return e?.fileList;
};

/** When the browser sends empty or octet-stream MIME, match extension to configured types. */
const isFileAllowedByMediaConfig = (file, checkDetails) => {
  const allowed = checkDetails?.allowedExtensions;
  if (!Array.isArray(allowed) || !allowed.length) return true;
  const t = (file.type || "").trim().toLowerCase();
  if (allowed.includes(file.type)) return true;
  const ext = (file.name || "").split(".").pop()?.toLowerCase() || "";
  if (!ext) return false;
  const ambiguous =
    !t ||
    t === "application/octet-stream" ||
    t === "binary/octet-stream";
  if (!ambiguous) return false;
  return allowed.some((mime) => {
    const part = String(mime.split("/")[1] || "").toLowerCase();
    if (!part) return false;
    if (part === "jpeg" || part === "jpg") return ext === "jpg" || ext === "jpeg";
    if (part === "svg+xml") return ext === "svg";
    if (part === "quicktime") return ext === "mov";
    return part === ext;
  });
};

/** Ant Design Select option row for product picker (value must stay stable for Mongo ids). */
const buildProductSelectOption = (p) => {
  if (!p?._id) return null;
  const code = p.variant_products?.[0]?.productCode;
  return {
    value: p._id,
    label: code ? `${p.productName} (${code})` : p.productName,
    product: p,
  };
};

const Banner = ({ section, device }) => {
  const intl = useIntl();
  const appWebUrlBase =
    typeof process.env.NEXT_PUBLIC_WEB_URL === "string"
      ? process.env.NEXT_PUBLIC_WEB_URL.trim()
      : "";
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

  // Only treat as video when URL is clearly video — NOT blob: (images use createObjectURL too).
  const isVideoMediaUrl = (url) =>
    typeof url === "string" &&
    (section === "video" ||
      /\/video\/upload\//i.test(url) ||
      /\.mp4(\?|#|$)/i.test(url) ||
      /\.webm(\?|#|$)/i.test(url));
  const [displaySave, seTdisplaySave] = useState(true);
  const [state, setState] = useState({});
  const [fields, setFields] = useState(
    Object.entries([]).map(([name, value]) => ({ name, value }))
  );
  const [sectionConfig, setSectionConfig] = useState(() =>
    device && section
      ? WebSections[device]?.find((sec) => sec.section == section)
      : undefined
  );
  const { user } = useSelector(({ login }) => login);
  const canView = canViewHomeContents(user);
  const canEdit = canEditHomeContents(user);
  const canAdd = canAddHomeContents(user);
  const canDelete = canDeleteHomeContents(user);
  const [form] = Form.useForm();
  const watchedMedia = Form.useWatch("media", form) || [];
  const isBestSellerProductPicker = section === "bestSeller";
  const [productSelectOptions, setProductSelectOptions] = useState([]);
  const [productSearchLoading, setProductSearchLoading] = useState(false);
  const productSearchTimerRef = useRef(null);
  const [productCache, setProductCache] = useState({});
  const productCacheRef = useRef({});
  useEffect(() => {
    productCacheRef.current = productCache;
  }, [productCache]);

  const mergeProductCache = useCallback((products) => {
    if (!Array.isArray(products) || !products.length) return;
    setProductCache((prev) => {
      const next = { ...prev };
      for (const p of products) {
        if (p?._id) next[String(p._id)] = p;
      }
      return next;
    });
  }, []);

  const formatVariantPrice = (p) => {
    if (!p || typeof p !== "object") return "—";
    const listing = p.listingGrandTotal;
    if (listing != null && listing !== "" && Number.isFinite(Number(listing))) {
      return `₹${Number(listing).toLocaleString("en-IN")}`;
    }
    const v =
      Array.isArray(p.variant_products) && p.variant_products.length
        ? p.variant_products[0]
        : p.variantProduct;
    if (!v) return "—";
    const n = v.finalPrice ?? v.grandTotal ?? v.price;
    if (n == null || n === "") return "—";
    return typeof n === "number" ? `₹${n.toLocaleString("en-IN")}` : `₹${n}`;
  };

  const runProductSearch = useCallback(
    (q) => {
      clearTimeout(productSearchTimerRef.current);
      productSearchTimerRef.current = setTimeout(async () => {
        setProductSearchLoading(true);
        try {
          const res = await axios.get(`${API_URL}/products`, {
            params: { search: q || "", page: 1, pageSize: 80 },
          });
          const rows = res.data?.data || [];
          mergeProductCache(rows);

          // Dropdown must show only what the API returned for this query (no stale merge).
          const map = new Map();
          for (const p of rows) {
            const opt = buildProductSelectOption(p);
            if (opt) map.set(String(opt.value), opt);
          }

          // Keep options for products already selected in other rows so labels stay visible.
          const mediaRows = form.getFieldValue("media") || [];
          for (const m of mediaRows) {
            const pid = m?.product;
            if (pid == null || pid === "") continue;
            const id = String(pid);
            if (map.has(id)) continue;
            const cached = productCacheRef.current[id];
            const opt = cached ? buildProductSelectOption(cached) : null;
            if (opt) map.set(id, opt);
          }

          setProductSelectOptions(Array.from(map.values()));
        } catch (e) {
          message.error("Product search failed");
        } finally {
          setProductSearchLoading(false);
        }
      }, 350);
    },
    [mergeProductCache, form]
  );

  useEffect(() => {
    if (!isBestSellerProductPicker || !state?.media?.length) return;
    const products = state.media.map((m) => m.product).filter((p) => p && p._id);
    mergeProductCache(products);
    const opts = products
      .map((p) => buildProductSelectOption(p))
      .filter(Boolean);
    setProductSelectOptions(opts);
  }, [isBestSellerProductPicker, state.media, mergeProductCache]);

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

  const getBannerPreviewSrc = (listIndex, stateRow) => {
    const row = watchedMedia[listIndex];
    const imageField = row?.image;
    if (imageField != null && imageField !== "") {
      if (typeof imageField === "string") {
        const s = imageField.trim();
        if (s) return resolveImageSrc(s);
      }
      const list = imageField.fileList || (Array.isArray(imageField) ? imageField : null);
      if (Array.isArray(list) && list[0]) {
        const f = list[0];
        if (f.url || f.thumbUrl) return f.url || f.thumbUrl;
        if (f.originFileObj) {
          try {
            return URL.createObjectURL(f.originFileObj);
          } catch (e) {
            /* ignore */
          }
        }
      }
      if (imageField.file?.originFileObj) {
        try {
          return URL.createObjectURL(imageField.file.originFileObj);
        } catch (e) {
          /* ignore */
        }
      }
    }
    if (stateRow?.image) {
      const s = String(stateRow.image).trim();
      if (s) return resolveImageSrc(s);
    }
    return "";
  };

  const getBestSellerRowImageSrc = (listIndex, stateRow) => {
    const row = watchedMedia[listIndex];
    const pid = row?.product;
    let p =
      (pid && productCache[String(pid)]) ||
      (stateRow?.product && typeof stateRow.product === "object"
        ? stateRow.product
        : null);
    if (p && typeof p === "object") {
      const imgs = (p.allImages || [])
        .slice()
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      const im = imgs[0]?.image;
      if (im) return resolveImageSrc(String(im));
    }
    if (stateRow?.image) {
      const s = String(stateRow.image).trim();
      if (s) return resolveImageSrc(s);
    }
    return "";
  };

  const router = useRouter();
  const bannerFetchGen = useRef(0);
  const [bannerLoading, setBannerLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // componentDidMount = useEffect
  useEffect(() => {}, []);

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
  const getDataFc = () => {
    if (!device || !section) return;
    if (!canView) {
      message.error("You are not authorized to view Home Contents");
      return;
    }
    const gen = ++bannerFetchGen.current;
    setBannerLoading(true);
    axios
      .get(`${API_URL}/homeslider/getBanner/${device}/${section}`)
      .then((response) => {
        if (gen !== bannerFetchGen.current) return;
        const data = response.data;
        setState(data || {});
        if (!data) {
          setFields(null);
          return;
        }
        setFields(
          Object.entries(data).map(([name, value]) => {
            if (name === "media" && Array.isArray(value)) {
              return {
                name,
                value: value.map((m) => {
                  const base = {
                    _id: m?._id,
                    order: m?.order,
                    title: m?.title,
                    sub_title: m?.sub_title,
                    url: m?.url,
                    product: m?.product?._id || m?.product,
                  };
                  if (section === "bestSeller") {
                    return {
                      ...base,
                      image:
                        typeof m?.image === "string" ? m.image : m?.image || "",
                    };
                  }
                  const img = m?.image;
                  if (typeof img === "string" && img.trim()) {
                    const url = resolveImageSrc(img.trim());
                    return {
                      ...base,
                      image: [
                        {
                          uid: `-${String(m._id || "new")}-${img.length}`,
                          name: (img.split("/").pop() || "image").slice(0, 120),
                          status: "done",
                          url,
                          thumbUrl: url,
                        },
                      ],
                    };
                  }
                  if (Array.isArray(img)) {
                    return { ...base, image: img };
                  }
                  // antd Upload requires fileList to always be an array
                  return { ...base, image: [] };
                }),
              };
            }
            return { name, value };
          })
        );
      })
      .catch((err) => {
        if (gen !== bannerFetchGen.current) return;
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
        if (gen === bannerFetchGen.current) {
          setBannerLoading(false);
        }
      });
  };

  const onSubmit = async (Data, { deleteOnly = false } = {}) => {
    if (!canEdit && !(deleteOnly && canDelete)) {
      message.error("You are not authorized to edit Home Contents");
      return;
    }
    const routeSection = String(router.query?.section || section || "").trim();
    const routeDevice = String(router.query?.device || device || "").trim();
    if (!routeSection || !routeDevice) {
      message.error("Page context missing; refresh and try again.");
      return;
    }

    setSaving(true);
    try {
      // Shallow-copy each media row so we never replace `image` fileList with a string on the
      // same objects the Form/Upload controls — antd Upload requires `fileList` to stay an array.
      const mediaData = (Data.media || []).map((m) => ({ ...m }));
      const payload = {
        ...Data,
        created_user: { name: user.name, id: user.id },
        media: mediaData,
      };
      try {
        if (deleteOnly && !canEdit) {
          // Delete-only: skip uploads and product/image sync
        } else if (routeSection === "bestSeller") {
          for (const media of mediaData) {
            const pid =
              media.product && typeof media.product === "object"
                ? media.product._id
                : media.product;
            media.product = pid || null;
            if (!media.product) {
              message.error("Select a product for every Best Seller row.");
              return;
            }
            const prev = state.media?.find(
              (d) => String(d._id) === String(media._id)
            );
            media.image =
              typeof media.image === "string" && media.image.trim()
                ? media.image.trim()
                : prev?.image || "";
          }
        } else {
          for (const media of mediaData) {
            let oldImage = null;
            if (media._id) {
              const oldImageData = state.media?.find(
                (details) => details._id == media._id
              );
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
                axios
                  .post(`${API_URL}/upload/deleteBannerImage`, {
                    path: oldImage,
                  })
                  .catch(() => {
                    // Best-effort delete (avoid unhandled promise rejections in dev overlay)
                  });
              }
              const formData = new FormData();
              formData.append("image", newFile);
              formData.append("homeSection", routeSection);
              formData.append("device", routeDevice);
              const dataImage = await axios.post(
                `${API_URL}/upload/uploadBannerImage?homeSection=${encodeURIComponent(routeSection)}&device=${encodeURIComponent(routeDevice)}`,
                formData,
                { headers: { "Content-Type": "multipart/form-data" } }
              );
              const p = dataImage.data?.path;
              if (!p) {
                message.error("Upload did not return a media URL");
                return;
              }
              const normalized = String(p).trim().replace(/\\/g, "/");
              media.image = /^https?:\/\//i.test(normalized)
                ? normalized
                : normalized.replace("public/", "/");
            }
          }
        }
      } catch (err) {
        const msg =
          err?.response?.data?.error ||
          err?.response?.data?.messagge ||
          err?.message ||
          "Image upload failed";
        message.error(msg);
        return;
      }
      payload.section = routeSection;
      payload.device = routeDevice;
      const res = await axios.post(
        `${API_URL}/homeslider/addBanner/${routeDevice}/${routeSection}`,
        payload
      );
      if (res.data.master == "error") {
        message.error("Not Updated" + res.data.messagge);
      } else {
        message.success("Updated");
        router.push(`/homePage/${routeDevice}/${routeSection}`);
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
    if (!device || !section) return;
    setSectionConfig(
      WebSections[device]?.find((sec) => sec.section == section)
    );
    getDataFc();
  }, [section, device]);
  
  if (!canView) {
    return (
      <div style={{ padding: 32, textAlign: "center", color: "#999" }}>
        You are not authorized to view this page.
      </div>
    );
  }

  return (
    <div>
      <Spin
        spinning={bannerLoading}
        tip={intl.formatMessage({
          id: "app.pages.common.loadingList",
          defaultMessage: "Loading…",
        })}
      >
      <Card className="card" title={`Manage ${sectionConfig?.title}`}>
        <Form
          layout="vertical"
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          fields={fields}
          scrollToFirstError
          initialValues={{
            media: [
              ...Array(
                sectionConfig?.numOfMedia ? sectionConfig.numOfMedia : 1
              ).keys(),
            ].map((_, idx) =>
              isBestSellerProductPicker
                ? {
                    order: idx + 1,
                    title: "",
                    sub_title: "",
                    product: undefined,
                    image: "",
                    url: "",
                  }
                : {
                    order: idx + 1,
                    image: [],
                  }
            ),
          }}
        >
            {
                sectionConfig?.headingRequired &&
                <Row gutter={12}>
                    <Col span ={8}>
                    <Form.Item
                        name="title"
                        label="Title"
                    >
                        <Input readOnly={!canEdit} />
                    </Form.Item>
                    </Col>
                    <Col span ={16}>
                    <Form.Item
                        name="sub_title"
                        label="Sub Title"
                    >
                        <Input readOnly={!canEdit} />
                    </Form.Item>
                    </Col>
                    
                </Row>
            }
            {
              sectionConfig?.extraData &&
              <Form.Item
                  name="extraData"
                  label="Add Extra Data"
              >
                  <Select 
                    mode="tags"
                    disabled={!canEdit}
                    style={{
                      width: '100%',
                    }}
                    placeholder="Add Extra Data" 
                  />
              </Form.Item>
            }
            {
              sectionConfig.mediaDetails && !isBestSellerProductPicker &&
              <div style={{textAlign: "center", paddingBottom:"10px"}}>
                <Text>allowed files: {sectionConfig.mediaDetails?.allowedExtensions.map((ext)=>ext.split("/")[1]).join(", ")}</Text><br/>
                <Text>Maximum Size: {sectionConfig.mediaDetails?.maxSize}</Text><br/>
                <Text>Recomended Size: {`${sectionConfig.mediaDetails?.width} X ${sectionConfig.mediaDetails?.height}`}</Text><br/>
              </div>
            }
            {
              isBestSellerProductPicker &&
              <div style={{ textAlign: "center", paddingBottom: "10px" }}>
                <Text type="secondary">
                  Search and select a product per row — image, link, and price come from the product. One product per order slot.
                </Text>
              </div>
            }
          

          <Divider />
              <Form.List name="media">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((field, i) => (
                      <div key={field.key || field.name}>
                        <Form.Item
                          name={[field.name, "_id"]}
                          hidden={true}
                        >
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
                                }
                              ]}
                            >
                              <InputNumber size="small" style={{width:"100%"}} disabled={!canEdit} />
                            </Form.Item>
                          </Col>
                          {
                            (sectionConfig?.mediaDetails?.title || sectionConfig?.media?.[i]?.title) &&
                            <Col span={3}>
                              <Form.Item
                                {...field}
                                label="Media Title"
                                name={[field.name, "title"]}
                                fieldKey={[field.fieldKey, "title"]}
                              >
                                <Input size="small" readOnly={!canEdit} />
                              </Form.Item>
                            </Col>
                          }
                          {
                            (sectionConfig?.mediaDetails?.sub_title || sectionConfig?.media?.[i]?.sub_title) &&
                            <Col span={isBestSellerProductPicker ? 3 : 4}>
                              <Form.Item
                                {...field}
                                label="Sub Title"
                                name={[field.name, "sub_title"]}
                                fieldKey={[field.fieldKey, "sub_title"]}
                              >
                                <Input size="small" readOnly={!canEdit} />
                              </Form.Item>
                            </Col>
                          }
                          {isBestSellerProductPicker ? (
                            <>
                              <Form.Item name={[field.name, "image"]} hidden>
                                <Input />
                              </Form.Item>
                              <Form.Item name={[field.name, "url"]} hidden>
                                <Input />
                              </Form.Item>
                              <Col span={8}>
                                <Form.Item
                                  {...field}
                                  label="Product"
                                  name={[field.name, "product"]}
                                  rules={[
                                    {
                                      required: true,
                                      message: "Select a product",
                                    },
                                  ]}
                                >
                                  <Select
                                    showSearch
                                    filterOption={false}
                                    onSearch={runProductSearch}
                                    onFocus={() => {
                                      if (productSelectOptions.length < 5) {
                                        runProductSearch("");
                                      }
                                    }}
                                    notFoundContent={
                                      productSearchLoading
                                        ? "Loading…"
                                        : "Type to search products"
                                    }
                                    loading={productSearchLoading}
                                    options={productSelectOptions}
                                    allowClear
                                    placeholder="Search by product name"
                                    style={{ width: "100%" }}
                                    onChange={(val, option) => {
                                      if (!val) return;
                                      const fromOpt = option?.product;
                                      if (fromOpt) {
                                        mergeProductCache([fromOpt]);
                                        return;
                                      }
                                      const opt = productSelectOptions.find(
                                        (o) => String(o.value) === String(val)
                                      );
                                      if (opt?.product) {
                                        mergeProductCache([opt.product]);
                                      }
                                    }}
                                    disabled={!canEdit}
                                  />
                                </Form.Item>
                              </Col>
                              <Col span={3}>
                                <Form.Item label="Price">
                                  <Text strong>
                                    {formatVariantPrice(
                                      (() => {
                                        const pid =
                                          watchedMedia[field.name]?.product;
                                        if (!pid) return null;
                                        const fromCache =
                                          productCache[String(pid)];
                                        if (fromCache) return fromCache;
                                        const sr =
                                          state?.media?.[field.name]?.product;
                                        return typeof sr === "object"
                                          ? sr
                                          : null;
                                      })()
                                    )}
                                  </Text>
                                </Form.Item>
                              </Col>
                              <Col span={3}>
                                <Form.Item label="Image">
                                  {(() => {
                                    const src = getBestSellerRowImageSrc(
                                      field.name,
                                      state?.media?.[field.name]
                                    );
                                    if (!src) {
                                      return <Text type="secondary">—</Text>;
                                    }
                                    return (
                                      <Image src={src} width={56} alt="" />
                                    );
                                  })()}
                                </Form.Item>
                              </Col>
                            </>
                          ) : (
                            <>
                              <Col span={2}>
                                <Form.Item
                                  name={[field.name, "image"]}
                                  fieldKey={[field.fieldKey, "image"]}
                                  label="Media"
                                  valuePropName="fileList"
                                  getValueFromEvent={normUploadFileList}
                                  getValueProps={(v) => {
                                    let fileList = [];
                                    if (v == null || v === "") fileList = [];
                                    else if (Array.isArray(v)) fileList = v;
                                    else if (
                                      typeof v === "string" &&
                                      v.trim()
                                    ) {
                                      const url = resolveImageSrc(v.trim());
                                      fileList = [
                                        {
                                          uid: `-n-${url.length}`,
                                          name: "image",
                                          status: "done",
                                          url,
                                          thumbUrl: url,
                                        },
                                      ];
                                    }
                                    return { fileList };
                                  }}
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
                                  {canEdit ? (
                                  <Upload
                                    maxCount={1}
                                    accept={(
                                      sectionConfig?.media?.[i]
                                        ?.allowedExtensions ||
                                      sectionConfig?.mediaDetails
                                        ?.allowedExtensions ||
                                      []
                                    ).join(",")}
                                    beforeUpload={(file) => {
                                      const checkDetails =
                                        sectionConfig?.media?.[i]
                                          ? sectionConfig?.media?.[i]
                                          : sectionConfig?.mediaDetails;
                                      const isAllowed =
                                        isFileAllowedByMediaConfig(
                                          file,
                                          checkDetails
                                        );

                                      if (!isAllowed) {
                                        message.error(
                                          "Please upload a file type allowed for this section (see formats listed above)."
                                        );
                                        seTdisplaySave(false);
                                        return Upload.LIST_IGNORE;
                                      }
                                      seTdisplaySave(true);
                                      return false;
                                    }}
                                    showUploadList={{
                                      removeIcon: (
                                        <DeleteOutlined
                                          onClick={() => seTdisplaySave(true)}
                                        />
                                      ),
                                    }}
                                  >
                                    <Button
                                      icon={<UploadOutlined />}
                                      size="small"
                                      style={{ marginTop: 6 }}
                                    >
                                      Upload
                                    </Button>
                                  </Upload>
                                  ) : (
                                    <Text type="secondary">—</Text>
                                  )}
                                </Form.Item>
                                {sectionConfig?.media?.[i] && (
                                  <div>
                                    <Text>
                                      Ext:{" "}
                                      {sectionConfig.media[
                                        i
                                      ]?.allowedExtensions
                                        .map((ext) => ext.split("/")[1])
                                        .join(", ")}
                                    </Text>
                                    <br />
                                    <Text>
                                      Size: {sectionConfig.media[i]?.maxSize}
                                    </Text>
                                    <br />
                                    <Text>
                                      Dimension:{" "}
                                      {`${sectionConfig.media[i]?.width} X ${sectionConfig.media[i]?.height}`}
                                    </Text>
                                    <br />
                                  </div>
                                )}
                              </Col>
                              <Col span={2}>
                                <Form.Item
                                  label={
                                    section === "video" ? "Preview" : "Image"
                                  }
                                >
                                  {(() => {
                                    const src = getBannerPreviewSrc(
                                      field.name,
                                      state?.media?.[field.name]
                                    );
                                    if (!src) {
                                      return <Text type="secondary">—</Text>;
                                    }
                                    if (isVideoMediaUrl(src)) {
                                      return (
                                        <video
                                          src={src}
                                          width={120}
                                          height={68}
                                          style={{
                                            objectFit: "cover",
                                            display: "block",
                                            maxWidth: "100%",
                                          }}
                                          controls
                                          muted
                                          playsInline
                                          preload="metadata"
                                        />
                                      );
                                    }
                                    return <Image src={src} width={50} alt="" />;
                                  })()}
                                </Form.Item>
                              </Col>
                              <Col span={9}>
                                <Form.Item
                                  {...field}
                                  label="URL"
                                  name={[field.name, "url"]}
                                  fieldKey={[field.fieldKey, "url"]}
                                >
                                  <Input
                                    size="small"
                                    readOnly={!canEdit}
                                    {...(device === "app" && appWebUrlBase
                                      ? { addonBefore: appWebUrlBase }
                                      : {})}
                                  />
                                </Form.Item>
                              </Col>
                            </>
                          )}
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
                          onClick={() => {
                            add(
                              isBestSellerProductPicker
                                ? {
                                    order: fields.length + 1,
                                    title: "",
                                    sub_title: "",
                                    product: undefined,
                                    image: "",
                                    url: "",
                                  }
                                : {
                                    order: fields.length + 1,
                                    image: [],
                                  }
                            );
                          }}
                          icon={<PlusOutlined />}
                        >
                          Add Media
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

export default Banner;
