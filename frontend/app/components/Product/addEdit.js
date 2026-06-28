import { useState, useEffect } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import router from "next/router";
import dynamic from "next/dynamic";
import { DeleteOutlined, PlusOutlined, UploadOutlined } from "@ant-design/icons";
import {
  Tag,
  Upload,
  Image,
  TreeSelect,
  InputNumber,
  Space,
  Button,
  Card,
  message,
  Divider,
  Col,
  Form,
  Input,
  Row,
  Select,
  Table,
  Checkbox,
  Radio,
  Typography 
} from "antd";
import func from "../../../util/helpers/func";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";
import {
  ARTIFICIAL_TYPE_VALUE,
  artificialRealForTypeKey,
  buildColorOptionsForTypeLabel,
  buildTypeSelectOptions,
  formatVariantComponentLabelWithExtras,
  isArtificialTypeKey,
  normalizeMetalTypeForForm,
  ensureSingleDefaultMetalComponent,
  prepareMetalComponentsForSave,
  resolveTypeKey,
} from "../../../util/variantComponents";

const { Title, Text } = Typography;

/** Ant Design Upload expects `fileList` to be an array; API returns certificate as a URL string. */
function certificateImageToFileList(value) {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "object" && value !== null) {
    if (Array.isArray(value.fileList)) return value.fileList;
    return [];
  }
  const url =
    typeof value === "string" && /^https?:\/\//i.test(value)
      ? value
      : typeof value === "string"
        ? IMG_URL + value
        : "";
  if (!url) return [];
  return [{ uid: "-1", name: "certificate", status: "done", url }];
}

/** Turn populated Mongoose refs into plain ids so Select options match. */
function refId(v) {
  if (v == null || v === "") return undefined;
  if (typeof v === "object" && v._id != null) return String(v._id);
  if (typeof v === "string" || typeof v === "number") return String(v);
  return undefined;
}

/** Default making row for distributed pricing (CSV imports often omit this). */
function defaultMakingCharges() {
  return {
    priceType: "fixed",
    price: 0,
    discount: 0,
    discountType: "percent",
  };
}

function normalizeVariantMaking(making) {
  if (!making || typeof making !== "object" || Array.isArray(making)) {
    return defaultMakingCharges();
  }
  return {
    ...defaultMakingCharges(),
    ...making,
    priceType: making.priceType || "fixed",
    discountType: making.discountType || "percent",
  };
}

function normalizeProductForEditForm(data) {
  if (!data || typeof data !== "object") return data;
  const out = { ...data };
  if (Array.isArray(out.productMetalComponents)) {
    out.productMetalComponents = ensureSingleDefaultMetalComponent(
      out.productMetalComponents.map((row) => {
        if (!row || typeof row !== "object") return row;
        return {
          ...row,
          metalType: refId(row.metalType) ?? row.metalType,
          metalPurity: refId(row.metalPurity) ?? row.metalPurity,
          metalColor: refId(row.metalColor) ?? row.metalColor,
          isDefault: Boolean(row.isDefault),
        };
      }),
    );
  }
  if (Array.isArray(out.productStoneComponents)) {
    out.productStoneComponents = out.productStoneComponents.map((row) => {
      if (!row || typeof row !== "object") return row;
      const stoneVariants = Array.isArray(row.stoneVariants)
        ? row.stoneVariants.map((sv) => ({
            ...sv,
            variantMaster: refId(sv?.variantMaster) ?? sv?.variantMaster,
            variantValue: refId(sv?.variantValue) ?? sv?.variantValue,
          }))
        : row.stoneVariants;
      return {
        ...row,
        stoneType: refId(row.stoneType) ?? row.stoneType,
        stoneColor: refId(row.stoneColor) ?? row.stoneColor,
        stoneVariants,
      };
    });
  }
  if (Array.isArray(out.productDiamondComponents)) {
    out.productDiamondComponents = out.productDiamondComponents.map((row) => {
      if (!row || typeof row !== "object") return row;
      const diamondVariants = Array.isArray(row.diamondVariants)
        ? row.diamondVariants.map((dv) => ({
            ...dv,
            variantMaster: refId(dv?.variantMaster) ?? dv?.variantMaster,
            variantValue: refId(dv?.variantValue) ?? dv?.variantValue,
          }))
        : row.diamondVariants;
      return { ...row, diamondVariants };
    });
  }
  if (Array.isArray(out.variants)) {
    out.variants = out.variants.map((row) => ({
      ...row,
      master: refId(row?.master) ?? row?.master,
      selectedValues: Array.isArray(row?.selectedValues)
        ? row.selectedValues.map((sv) => refId(sv) ?? sv)
        : row?.selectedValues,
    }));
  }
  if (Array.isArray(out.variant_products)) {
    out.variant_products = out.variant_products.map((vp) => {
      if (!vp || typeof vp !== "object") return vp;
      const comb = Array.isArray(vp.variantCombination)
        ? vp.variantCombination.map((c) => refId(c) ?? c)
        : vp.variantCombination;
      return {
        ...vp,
        variantCombination: comb,
        making: normalizeVariantMaking(vp.making),
      };
    });
  }
  return out;
}

const Default = ({ getCategories = [], getData = [], id=null }) => {
  const Editor = dynamic(() => import("../Editor/index"));
  const intl = useIntl();
  const [state, seTstate] = useState(getData);
  const [fields, seTfields] = useState(() =>
    Object.entries(getData).map(([name, value]) =>
      name === "certificateImage"
        ? { name, value: certificateImageToFileList(value) }
        : { name, value }
    )
  );
  const [initialValues, setInitialValues] = useState({
    components: [""],
    shopFor: ["women"],
    productType: false,
    priceType: "distributed",
    productMetalComponents: [
      { componentType: "metal", componentQty: 1, isDefault: true },
    ],
  })
  const [dataCategories, seTdataCategories] = useState(getCategories);
  const [dataVariants, setDataVariants] = useState({});
  const [variantsOp, seTvariantsOp] = useState({ options: [""] });
  const [dataBrands, seTdataBrands] = useState([]);
  const [variantCombinations, setVariantCombinations] = useState([]);
  const { user } = useSelector(({ login }) => login);
  const { settings } = useSelector(({ settings }) => settings);
  const [metals, setMetals] = useState([]);
  const [metalsList, setMetalsList] = useState([]);
  const [metalDetails, setMetalDetails] = useState(null);
  const [stones, setStones] = useState([]);
  const [stonesList, setStonesList] = useState([]);
  const [stoneAttributes, setStoneAttributes] = useState([]);
  const [priceType, setPriceType] = useState("distributed");
  const [metalPurityList, setMetalPurityList] = useState([]);
  const [metalColorList, setMetalColorList] = useState([]);
  const [stoneColorList, setStoneColorList] = useState([]);
  const [vendorList, setVendorList] = useState([]);
  const [occassionList, setOccassionList] = useState([]);
  const [tagList, setTagList] = useState([]);
  const [certificationList, setCertificationList] = useState([]);
  const [promiseList, setPromiseList] = useState([]);
  const [purchaseIncludeList, setPurchaseIncludeList] = useState([]);
  const [productComponents, setProductComponents] = useState([]);
  const [productMetalComponents, setProductMetalComponents] = useState([]);
  /** Single product-level type (Gold / Silver / Platinum / Artificial) for all variant rows. */
  const [productVariantType, setProductVariantType] = useState(null);
  const [diamondVariants, setDiamondVariants] = useState([]);
  const [diamondVariantsPrice, setDiamondVariantsPrice] = useState([]);
  const [productDiamondComponents, setProductDiamondComponents] = useState([]);
  const [productStoneComponents, setProductStoneComponents] = useState([]);
  const [makingPriceType, setMakingPriceType] = useState("fixed");
  const [productType, setProductType] = useState(false)
  const [gst,]= useState(settings.gst)
  const [taxTypesList, setTaxTypesList] = useState([])
  const [form] = Form.useForm();
  const [displaySave, seTdisplaySave] = useState(true);
    useEffect(() => {
      console.log("diamondVariants", diamondVariants)
    },[diamondVariants])

  // Ensure Variant Components always show at least one card/row.
  useEffect(() => {
    const cur = form.getFieldValue("productMetalComponents");
    if (!Array.isArray(cur) || cur.length === 0) {
      form.setFieldsValue({
        productMetalComponents: [
          { componentType: "metal", componentQty: 1, isDefault: true },
        ],
      });
    }
  }, [form]);

  const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;
  const ALLOWED_UPLOAD_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/webp",
    "video/mp4",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ]);

  const isAbsoluteUrl = (value) =>
    typeof value === "string" && /^https?:\/\//i.test(value);

  const resolveMediaSrc = (value) => {
    if (!value) return "";
    if (isAbsoluteUrl(value)) return value;
    return IMG_URL + value;
  };

  const getUploadErrorMessage = (mimeType) => {
    if (mimeType?.startsWith("image/")) return intl.messages["app.pages.common.onlyImage"];
    return "Invalid file type. Allowed: jpeg, jpg, png, gif, mp4, pdf, doc, docx";
  };

   async function getDataFc() {
    try {
      const response = await axios.get(`${API_URL}/products/${id}`);
      const output = response.data;
      const normalized = normalizeProductForEditForm(output);
      seTstate(normalized);
      seTfields(
        Object.entries(normalized).map(([name, value]) =>
          name === "certificateImage"
            ? { name, value: certificateImageToFileList(value) }
            : { name, value }
        )
      );
      form.setFieldsValue(normalized);
      setTimeout(() => {
        if (id) {
          hydrateVariantCombinationsFromLoadedProduct();
        } else {
          selectVariants();
        }
        handleComponentChange();
        updateMetalComponents();
        updateStoneComponents();
        updateDiamondComponents();
      }, 500);
    } catch (err) {
      console.error("Failed to load product", err);
      message.error(
        err?.response?.data?.message?.messagge ||
          err?.response?.data?.messagge ||
          "Could not load product details"
      );
    }
  }

  const checkUniqueProductCode = async (rule, value) =>{
    if(!value){
      return Promise.reject("Please Enter Product Code");
    }
    else{
      var request = {
        productCode: value.trim()
      }
      if(id)
        request.productId = id;
      try{
        var axiosResponse = await axios.post(API_URL + "/products/checkProductCodeAvailable",request)
        if(axiosResponse.data){
          if(axiosResponse.data.success)
            return Promise.resolve();
        }
      }
      catch(error){
        console.log(error)
      }
      return Promise.reject("Product Code Already Taken")
    }
  }

  const checkUniqueSeoUrl = async (rule, value) =>{
    if(!value){
      return Promise.reject("Please Enter Seo Url");
    }
    else{
      var request = {
        seoUrl: value.trim()
      }
      if(id)
        request.productId = id;
      try{
        var axiosResponse = await axios.post(API_URL + "/products/checkProductSeoAvailable",request)
        if(axiosResponse.data){
          if(axiosResponse.data.success)
            return Promise.resolve();
        }
      }
      catch(error){
        console.log(error)
      }
      return Promise.reject("Seo Url Already Taken")
    }
  }
  const getMetals = () =>{
    axios
      .get(API_URL + "/masters/metalsWithVariants/")
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setMetals(res.data);
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: String(res.data[i]._id),
            });
          }
          setMetalsList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }
  const getOccassions = () =>{
    axios
      .get(API_URL + "/masters/occassions")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setOccassionList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }
  const getTaxTypes = () => {
    axios
      .get(API_URL + "/masters/taxTypes")
      .then((res) => {
        if (res.data?.length > 0) {
          setTaxTypesList(
            res.data.map((t) => ({
              label: `${t.name} (${t.valueType === "fixed" ? "₹" : ""}${t.defaultValue}${t.valueType === "percent" ? "%" : ""})`,
              value: t._id,
              name: t.name,
              valueType: t.valueType === "fixed" ? "fixed" : "percent",
              defaultValue: Number(t.defaultValue) || 0,
            }))
          );
        }
      })
      .catch((err) => console.log(err));
  };

  const resolveTaxMeta = (priceFormData) => {
    const taxTypeId = priceFormData?.taxType;
    const fromList = taxTypesList.find((t) => String(t.value) === String(taxTypeId ?? ""));
    if (fromList) {
      const rate =
        priceFormData?.taxValue != null && priceFormData?.taxValue !== ""
          ? Number(priceFormData.taxValue)
          : fromList.defaultValue;
      return {
        taxType: taxTypeId,
        taxName: fromList.name,
        taxValueType: priceFormData?.taxValueType || fromList.valueType,
        taxValue: Number.isFinite(rate) ? rate : fromList.defaultValue,
      };
    }
    const fallbackRate = Number(priceFormData?.taxValue ?? gst) || 0;
    return {
      taxType: taxTypeId || undefined,
      taxName: priceFormData?.taxName || "GST",
      taxValueType: priceFormData?.taxValueType === "fixed" ? "fixed" : "percent",
      taxValue: fallbackRate,
    };
  };

  const calcTaxAmount = (base, meta) => {
    const b = Number(base) || 0;
    if (meta.taxValueType === "fixed") return Math.round(Number(meta.taxValue) || 0);
    return Math.round((b * (Number(meta.taxValue) || 0)) / 100);
  };

  const syncGrandTotalFromTax = (priceIndex) => {
    const formData = form.getFieldsValue();
    const row = formData.variant_products?.[priceIndex];
    if (!row) return;
    const preTax = Number(row.finalPrice) || 0;
    const taxAmt = parseInt(row.gst, 10) || 0;
    const newFieldsValue = { ...formData };
    newFieldsValue.variant_products[priceIndex].grandTotal = preTax + taxAmt;
    form.setFieldsValue(newFieldsValue);
  };

  const getTags = () =>{
    axios
      .get(API_URL + "/masters/tags")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setTagList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }
  const getCertifications = () =>{
    axios
      .get(API_URL + "/masters/certifications")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setCertificationList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }
  const getPromises = () =>{
    axios
      .get(API_URL + "/masters/promises")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setPromiseList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }
  const getPurchaseIncludes = () =>{
    axios
      .get(API_URL + "/masters/purchaseincludes")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setPurchaseIncludeList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }
  const getMetalColors = () =>{
    axios
      .get(API_URL + "/masters/metalcolors")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setMetalColorList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }

  const getStoneColors = () =>{
    axios
      .get(API_URL + "/masters/stonecolors")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setStoneColorList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }

  const getVendors = () =>{
    axios
      .get(API_URL + "/masters/vendors")
      .then((res) => {
        if (res.data.length > 0) {
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          setVendorList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }

  const handleComponentChange = () => {
    const formData = form.getFieldsValue();
    const metalRows = Array.isArray(formData.productMetalComponents)
      ? formData.productMetalComponents
      : [];
    const stoneRows = Array.isArray(formData.productStoneComponents)
      ? formData.productStoneComponents
      : [];
    const artificialReal = formData.artificialReal;
    if (metalRows.length > 0) {
      const firstType = normalizeMetalTypeForForm(
        metalRows[0].metalType,
        artificialReal,
        metals,
      );
      if (firstType) {
        setProductVariantType(firstType);
        const synced = metalRows.map((row) => ({
          ...row,
          metalType: firstType,
        }));
        form.setFieldsValue({ productMetalComponents: synced });
        if (!isArtificialTypeKey(firstType)) {
          handleMetalChange(firstType, 0);
        }
      }
    }
    setPriceType("distributed");
    setProductType(false);
    form.setFieldsValue({ priceType: "distributed", productType: false });
  }

  const handleMetalChange = (value, key) => {
    if (!value || isArtificialTypeKey(value)) {
      setMetalPurityList((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    const selectedMetal = metals.filter(
      (metal) => String(metal._id) === String(value),
    )[0];
    const purities = [];
    selectedMetal?.purity?.forEach((metalPurity) => {
      purities.push({
        label: metalPurity.name,
        value: metalPurity._id,
      });
    });
    setMetalPurityList((prev) => ({
      ...prev,
      [key]: purities,
    }));
  };

  const syncProductVariantType = (typeValue) => {
    if (!typeValue) return;
    setProductVariantType(typeValue);
    form.setFieldsValue({
      artificialReal: artificialRealForTypeKey(typeValue),
    });
    const rows = form.getFieldValue("productMetalComponents") || [];
    const updated = rows.map((row) => ({
      ...row,
      metalType: typeValue,
      metalPurity: undefined,
      metalColor: undefined,
    }));
    form.setFieldsValue({ productMetalComponents: updated });
    setMetalPurityList({});
    if (!isArtificialTypeKey(typeValue)) {
      handleMetalChange(typeValue, 0);
    }
    updateMetalComponents();
  };
  const handleStoneChange = (value, key) =>{
    var newState = stoneAttributes;
    if(!newState[key])
      newState[key]=[];
    if(!value)
      return setStoneAttributes(newState);
    var selectedStone = stones.filter((stone) => String(stone._id) === String(value))[0];
    var variants = [];
    newState[key] = selectedStone?.variants
    setStoneAttributes(newState);
  }
  const getStones = () =>{
    axios
      .get(API_URL + "/masters/stonesWithVariantsPricing/")
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setStones(res.data);
          const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: String(res.data[i]._id),
            });
          }
          setStonesList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }
  const getDiamondVariants = () =>{
    axios
      .get(API_URL + "/masters/diamondWithVariantsPricing/")
      .then((res) => {
        if (res.data.diamondVariants) {
          setDiamondVariants(res.data.diamondVariants);
          setDiamondVariantsPrice(res.data.diamondVariantPricing);
          /* const dataManipulate = [];
          for (const i in res.data) {
            dataManipulate.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          } */
          //setStonesList(dataManipulate);
        }
      })
      .catch((err) => console.log(err));
  }

  // componentDidMount = useEffect
  useEffect(() => {
    if (!id || taxTypesList.length === 0) return;
    const timer = setTimeout(() => {
      const vps = form.getFieldsValue()?.variant_products;
      if (!Array.isArray(vps) || vps.length === 0) return;
      vps.forEach((_, index) => updatePrice(index));
    }, 700);
    return () => clearTimeout(timer);
  }, [id, taxTypesList.length]);

  useEffect(() => {
    getMetals();
    getStones();
    getDiamondVariants();
    getDataCategory();
    getDataVariants();
    //getDataBrands();
    getMetalColors();
    getStoneColors();
    getTags();
    getTaxTypes();
    getCertifications();
    getPurchaseIncludes();
    getVendors();
    /* if(id){
      setTimeout(()=>{
        getDataFc();
      },500)
      
    } */
  }, []);
  // Load product as soon as id is known — do not wait for master lists (stones/variants
  // may be empty in a new DB and previously blocked getDataFc entirely).
  useEffect(() => {
    if (!id) return;
    getDataFc();
  }, [id]);

  // Re-sync price/component UI after master data arrives (may load after product fetch).
  useEffect(() => {
    if (!id || !state?._id) return;
    const timer = setTimeout(() => {
      handleComponentChange();
      updateMetalComponents();
      updateStoneComponents();
      updateDiamondComponents();
    }, 300);
    return () => clearTimeout(timer);
  }, [metalsList, stonesList, dataVariants, state?._id]);
  
  useEffect(() => {
    if (productType) {
      if (id) selectVariants();
      return;
    }
    // Single-product mode: show one variant card per saved SKU (do not collapse to a single row).
    const formData = form.getFieldsValue();
    const vps = formData.variant_products;
    if (Array.isArray(vps) && vps.length > 0) {
      hydrateVariantCombinationsFromLoadedProduct();
    } else {
      setVariantCombinations([[]]);
    }
  }, [productType])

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

  const onSubmit = async (Data) => {
    //console.log(Data);return;
    seTdisplaySave(false);
    if (!id) {
      const vps = Array.isArray(Data?.variant_products) ? Data.variant_products : [];
      const hasSku = vps.some(
        (vp) =>
          vp &&
          typeof vp === "object" &&
          String(vp.productCode || "").trim().length > 0,
      );
      if (!hasSku) {
        message.error("Please add at least one variant (Product Code) before saving the product.");
        seTdisplaySave(true);
        return;
      }
    }
    Data.productType = false;
    Data.priceType = "distributed";
    Data["created_user"] = { name: user.name, id: user.id };
    if (Data.styleNo == null && state?.styleNo != null) {
      Data.styleNo = state.styleNo;
    }
    if (!Data.seo && Data.productName) {
      Data.seo = func.replaceSeoUrl(Data.productName);
    }
    if (Array.isArray(Data.variant_products)) {
      Data.variant_products = Data.variant_products.map((vp) => {
        if (!vp || typeof vp !== "object") return vp;
        const { quantity, initialQuantity, ...rest } = vp;
        return rest;
      });
    }
    Data.occassions = [];
    Data.promises = [];
    Data.productStoneComponents = [];
    Data.productDiamondComponents = [];
    if (Array.isArray(Data.productMetalComponents)) {
      if (Data.productMetalComponents.length > 0) {
        Data.productMetalComponents = ensureSingleDefaultMetalComponent(
          Data.productMetalComponents,
        );
        const hasDefault = Data.productMetalComponents.some((r) => r?.isDefault);
        if (!hasDefault) {
          message.error("Please select a default variant.");
          seTdisplaySave(true);
          return;
        }
      }
      Data.productMetalComponents = prepareMetalComponentsForSave(
        Data.productMetalComponents,
        metals,
      );
    }
    const typeForFlag =
      productVariantType ||
      resolveTypeKey(Data.productMetalComponents?.[0]?.metalType, metals);
    Data.artificialReal = artificialRealForTypeKey(typeForFlag);
    try {
      const certificateFile =
        Data?.certificateImage?.file?.originFileObj ||
        Data?.certificateImage?.fileList?.[0]?.originFileObj ||
        Data?.certificateImage?.[0]?.originFileObj ||
        null;

      if (certificateFile) {
        const formData = new FormData();
        formData.append("file", certificateFile);
        formData.append("folder", "certificate");

        const dataImage = await axios.post(`${API_URL}/common-upload/single`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        Data["certificateImage"] = dataImage?.data?.file?.url || state.certificateImage;
      } else {
        Data["certificateImage"] = state.certificateImage;
      }
    } catch (err) {
      console.log(err);
      message.error("Certificate upload failed. Please try again.");
      seTdisplaySave(true);
      return;
    }
    axios
      .post(`${API_URL}/products/add`, Data)
      .then((res) => {
        if (res.data.variant == "error") {
          message.error(
            `${intl.messages["app.pages.product.notAdded"]} ${res.data.messagge || ""}`.trim(),
          );
        } else {
          message.success(intl.messages["app.pages.product.added"]);

          router.push("/products/list");
        }
        seTdisplaySave(true);
      })
      .catch((err) =>{
        seTdisplaySave(true);
        console.log(err)
      } );
  };

  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  const getDataCategory = () => {
    axios
      .get(`${API_URL}/categories`)
      .then((res) => {
        if (res.data.length > 0) {
          const data = func.getCategoriesTreeOptions(res.data, true);
          seTdataCategories(data);
        }
      })
      .catch((err) => console.log(err));
  };

  const getDataVariants = () => {
    axios
      .get(`${API_URL}/variants`)
      .then((res) => {
        if (res.data.length > 0) {
          const details = [];
          console.log("datavariant", res.data)
          for (const i in res.data) {
            details.push({
              label: res.data[i].name,
              value: res.data[i]._id,
            });
          }
          
          setDataVariants({ options: details, data: res.data });
          if(id){
            setTimeout(() => {
              selectBeforeVariants(res.data);
            }, 500);
          }
          
        }
      })
      .catch((err) => console.log(err));
  };
  useEffect(()=>{
    if(dataVariants){
      console.log("dataVariants",dataVariants);
    }
  },[dataVariants])
  const selectBeforeVariants = async (variantsData) => {
    const formData = form.getFieldsValue();

    const variant = formData.variants;

    const datas = variantsOp.options;

    for (const i in variant) {
      const dataVariant = variantsData.filter(
        (x) => x._id === variant[i].master
      );

      const dataManipulate = [];
      const datas = variantsOp.options;

      for (const i in dataVariant[0].variants) {
        dataManipulate.push({
          label: dataVariant[0].variants[i].name,
          value: dataVariant[0].variants[i]._id,
        });
      }
      datas[i] = dataManipulate;

      seTvariantsOp({ options: datas, data: dataVariant.variants });
    } 

    seTvariantsOp({ options: datas });
  };

  let getProducts = (arrays) => {
    if (arrays.length === 0) {
      return [[]];
    }

    let results = [];

    getProducts(arrays.slice(1)).forEach((product) => {
      arrays[0].forEach((value) => {
        results.push([value].concat(product));
      });
    });

    return results;
  };

  let getAllCombinations = (attributes) => {
    let attributeNames = Object.keys(attributes);

    let attributeValues = attributeNames.map((name) => attributes[name]);

    return getProducts(attributeValues).map((product) => {
      const obj = {};
      attributeNames.forEach((name, i) => {
        obj[name] = product[i];
      });
      return obj;
    });
  };

  const selectVariants = () => {
    const formData = form.getFieldsValue();
    var newFieldsValue=formData;
    const varib = [];
    if (!Array.isArray(formData.variants) || formData.variants.length === 0) {
      setVariantCombinations([[]]);
      return;
    }
    if (formData.variants.length > 0) {
      for (const i in formData.variants) {
        var variantDetails = dataVariants.data.filter((variant)=>variant._id==formData.variants[i].master)[0];
        const varib2 = [];
        for (const j in formData.variants[i].selectedValues) {
          var selectedValueDetail= variantDetails.variants.filter((variant)=>variant._id==formData.variants[i].selectedValues[j])[0]
          varib2.push(selectedValueDetail);
        }
        varib[formData.variants[i].master] = varib2;
      }
      const objToArr = getAllCombinations(varib);
      const DataS = [];
      for (const i in objToArr) {
        const variantsP = Object.entries(objToArr[i]).map(
          ([key, initialValue]) => ({ key, initialValue })
        );
        DataS.push(variantsP);
        if(!newFieldsValue.variant_products[i])
          newFieldsValue.variant_products[i]={};
        newFieldsValue.variant_products[i].variantCombination = variantsP.map((options)=>options.initialValue._id)
      }
      setVariantCombinations(DataS);
      form.setFieldsValue(newFieldsValue)
    }
  };

  /** When editing, render one card per saved SKU — do not drop rows vs cartesian rebuild. */
  const hydrateVariantCombinationsFromLoadedProduct = () => {
    const formData = form.getFieldsValue();
    const vps = formData.variant_products;
    if (!Array.isArray(vps) || vps.length === 0) {
      selectVariants();
      return;
    }
    const combos = vps.map((vp) => {
      const comboRaw = vp?.variantCombination;
      if (!Array.isArray(comboRaw) || comboRaw.length === 0) {
        return [
          {
            key: "sku",
            initialValue: {
              name: vp?.productCode || "Variant",
              _id: vp?._id || "",
            },
          },
        ];
      }
      return comboRaw.map((opt) => {
        if (opt && typeof opt === "object") {
          const nm = opt.name || opt.value || opt.title || "Option";
          const vn =
            opt.variant && typeof opt.variant === "object" ? opt.variant.name || opt.variant.title : "";
          return {
            key: vn || "dim",
            initialValue: { name: nm, _id: opt._id, value: opt.value },
          };
        }
        return {
          key: "dim",
          initialValue: { name: String(opt), _id: opt },
        };
      });
    });
    setVariantCombinations(combos);
  };

  /** Single-product mode: add a second (or Nth) sellable SKU with its own size, stock, code and price. */
  const addAnotherSkuRow = () => {
    const formData = form.getFieldsValue();
    const vpsRaw = formData.variant_products;
    const vps = Array.isArray(vpsRaw) ? vpsRaw.map((x) => (x && typeof x === "object" ? { ...x } : {})) : [];
    const deep = (o) => {
      try {
        return JSON.parse(JSON.stringify(o ?? {}));
      } catch {
        return {};
      }
    };
    const base = vps.length ? deep(vps[vps.length - 1]) : {};
    delete base._id;
    base.productCode = "";
    if (!productType) {
      base.variantCombination = null;
    }
    delete base.quantity;
    delete base.initialQuantity;
    ["metalDetails", "stoneDetails", "diamondDetails"].forEach((k) => {
      if (!Array.isArray(base[k])) return;
      base[k] = base[k].map((row) => {
        if (!row || typeof row !== "object") return row;
        const { _id, ...rest } = row;
        return rest;
      });
    });
    vps.push(base);
    form.setFieldsValue({ variant_products: vps });
    setVariantCombinations((prev) => [
      ...prev,
      [{ key: "sku", initialValue: { name: "New SKU", _id: "" } }],
    ]);
    setTimeout(() => {
      updatePrice(vps.length - 1);
    }, 0);
  };

  const setDefaultMetalComponentIndex = (index) => {
    const rows = form.getFieldValue("productMetalComponents") || [];
    form.setFieldsValue({
      productMetalComponents: rows.map((row, i) => ({
        ...row,
        isDefault: i === index,
      })),
    });
  };

  const updateMetalComponents = () => {
    const formData = form.getFieldsValue();
    const compList = [];
    if (
      !Array.isArray(formData.productMetalComponents) ||
      formData.productMetalComponents.length === 0
    ) {
      setProductMetalComponents([]);
      return;
    }
    for (const i in formData.productMetalComponents) {
      const row = formData.productMetalComponents[i];
      if (!row?.metalType) continue;
      let price = 0;
      if (!isArtificialTypeKey(row.metalType) && row.metalPurity) {
        const selectedMetal = metals.find(
          (metal) => String(metal._id) === String(row.metalType),
        );
        const selectedPurity = selectedMetal?.purity?.find(
          (purity) => String(purity._id) === String(row.metalPurity),
        );
        price =
          selectedPurity?.price ??
          selectedMetal?.price ??
          0;
      }
      compList[i] = productMetalComponents[i] || {};
      compList[i].shortName = formatVariantComponentLabelWithExtras(
        row,
        metals,
        metalColorList,
      );
      compList[i].defaultPrice = price;
      compList[i].componentType = "metal";
    }
    setProductMetalComponents(compList);
  }

  const updateStoneComponents = () => {
    const formData = form.getFieldsValue();
    const compList = [];
    if (!Array.isArray(formData.productStoneComponents) || formData.productStoneComponents.length === 0) {
      setProductStoneComponents([]);
      return;
    }
    if (formData.productStoneComponents.length > 0) {
      for (const i in formData.productStoneComponents) {
        if(formData.productStoneComponents[i].stoneType){
          let shortName = [];
          let componentName;
          let componentType;
          let price = 0;
          let priceType = null;
          let weightUnit = null;
          
          var selectedStone = stones.filter((stone) => String(stone._id) === String(formData.productStoneComponents[i].stoneType))[0];
          if (!selectedStone) {
            continue;
          }
          componentName = selectedStone?.name
          var componentVariants = formData?.productStoneComponents[i]?.stoneVariants;
          if(componentVariants){
            var priceDependentIds=[];
            /* for (const [key, value] of Object.entries(componentVariants)) {
              if(value){
                var selectedVariantGroup = selectedStone.variants.filter((variant)=>variant.name===key)[0];
                var selectedVariant = selectedVariantGroup.variants.filter((variant)=>variant._id==value)[0]
                shortName.push(selectedVariant.name);
                if(selectedVariantGroup.priceDependant){
                  priceDependentIds.push(value);
                }
              }
            } */
            for (const componentVariant of componentVariants) {
              if(componentVariant.variantValue){
                var selectedVariantGroup = (selectedStone.variants || []).filter((variant)=>variant._id===componentVariant.variantMaster)[0];
                if (!selectedVariantGroup || !Array.isArray(selectedVariantGroup.variants)) continue;
                var selectedVariant = selectedVariantGroup.variants.filter((variant)=>variant._id==componentVariant.variantValue)[0];
                if (selectedVariant?.name) shortName.push(selectedVariant.name);
                if(selectedVariantGroup.priceDependant){
                  priceDependentIds.push(componentVariant.variantValue);
                }
              }
            }
            var variantPrices = Array.isArray(selectedStone?.variant_price) ? selectedStone.variant_price : [];
            var priceExists = variantPrices.findIndex((varPrice)=>{
              if (!varPrice || !Array.isArray(varPrice.variant_id)) return false;
              let subset = varPrice.variant_id.every(a => priceDependentIds.some(b => a === b));
              let sameLength = varPrice.variant_id.length === priceDependentIds.length;
              return subset && sameLength;
            });
            price = priceExists!=-1 ? variantPrices[priceExists].price : (selectedStone.price?selectedStone.price:0)
            priceType = selectedStone.priceType;
            weightUnit = selectedStone.weightUnit;
          }
          //price = selectedStone.price?selectedStone.price:1000
          componentType = 'stone';
          if(componentName){
            if(!productStoneComponents[i])
              compList[i] = { };
            else
              compList[i] = productStoneComponents[i];

            compList[i].shortName = `${componentName} (${shortName.join(" - ")})`;
            const srow = formData.productStoneComponents[i];
            const ssz = srow?.componentSize != null ? String(srow.componentSize).trim() : "";
            const sqc = srow?.componentQty != null && srow.componentQty !== "" ? Number(srow.componentQty) : NaN;
            if (ssz || (Number.isFinite(sqc) && sqc > 0)) {
              const parts = [];
              if (ssz) parts.push(`size ${ssz}`);
              if (Number.isFinite(sqc) && sqc > 0) parts.push(`qty ${sqc}`);
              if (parts.length) compList[i].shortName += ` — ${parts.join(", ")}`;
            }
            
            compList[i].defaultPrice = price
            compList[i].priceType = priceType
            compList[i].weightUnit = weightUnit
            compList[i].componentType = componentType
          }
        }
        
      }
      setProductStoneComponents(compList);
    } else {
      setProductStoneComponents([]);
    }
  }

  const updateDiamondComponents = () => {
    const formData = form.getFieldsValue();
    const compList = [];
    if (!Array.isArray(formData.productDiamondComponents) || formData.productDiamondComponents.length === 0) {
      setProductDiamondComponents([]);
      return;
    }
    if (formData.productDiamondComponents.length > 0) {
      for (const i in formData.productDiamondComponents) {
        let shortName = [];
        let componentName;
        let componentType;
        let price = 0;
        let priceType = null;
        let weightUnit = null;
        
        //var selectedStone = stones.filter((stone)=> stone._id===formData.productStoneComponents[i].stoneType)[0];
        componentName = "Diamond"
        var componentVariants = formData.productDiamondComponents[i].diamondVariants;
        if(componentVariants){
          var priceDependentIds=[];
          for (const componentVariant of componentVariants) {
            if(componentVariant.variantValue){
              var selectedVariantGroup = diamondVariants.filter((variant)=>variant._id===componentVariant.variantMaster)[0];
              var selectedVariant = selectedVariantGroup?.variants?.filter((variant)=>variant?._id==componentVariant?.variantValue)[0];
              shortName.push(selectedVariant?.name);
              if(selectedVariantGroup?.priceDependant){
                priceDependentIds.push(componentVariant?.variantValue);
              }
            }
          }
          var variantPrices = Array.isArray(diamondVariantsPrice) ? diamondVariantsPrice : [];
          var priceExists = variantPrices.findIndex((varPrice)=>{
            if (!varPrice || !Array.isArray(varPrice.variant_id)) return false;
            let subset = varPrice.variant_id.every(a => priceDependentIds.some(b => a === b));
            let sameLength = varPrice.variant_id.length === priceDependentIds.length;
            return subset && sameLength;
          });
          price = priceExists!=-1 ? variantPrices[priceExists].price : 0
        }
        if(componentName && shortName.length>0){
          if(!productDiamondComponents[i])
            compList[i] = { };
          else
            compList[i] = productDiamondComponents[i];

          compList[i].shortName = `${componentName} (${shortName.join(" - ")})`;
          const drow = formData.productDiamondComponents[i];
          const dsz = drow?.componentSize != null ? String(drow.componentSize).trim() : "";
          const dqc = drow?.componentQty != null && drow.componentQty !== "" ? Number(drow.componentQty) : NaN;
          if (dsz || (Number.isFinite(dqc) && dqc > 0)) {
            const parts = [];
            if (dsz) parts.push(`size ${dsz}`);
            if (Number.isFinite(dqc) && dqc > 0) parts.push(`qty ${dqc}`);
            if (parts.length) compList[i].shortName += ` — ${parts.join(", ")}`;
          }
          
          compList[i].defaultPrice = price
        }
      }
      console.log(compList);
      setProductDiamondComponents(compList);
    } else {
      setProductDiamondComponents([]);
    }
  }

  const updateComponents = () => {
    const formData = form.getFieldsValue();
    const compList = [];
    if (!Array.isArray(formData.components) || formData.components.length === 0) {
      setProductComponents([]);
      return;
    }
    if (formData.components.length > 0) {
      for (const i in formData.components) {
        let shortName = [];
        let componentName;
        let componentType;
        let price = 0;
        if(i==0 && formData.components[i].metalType){
          var selectedMetal = metals.filter((metal)=> metal._id===formData.components[i].metalType)[0];
          if(formData.components[i].metalPurity){
            var selectedPurity = selectedMetal.purity.filter((purity)=>purity._id == formData.components[i].metalPurity)[0]
            shortName.push(selectedPurity.name);
            price = selectedPurity.price?selectedPurity.price:(selectedMetal.price?selectedMetal.price:1000)
          }
          componentName = selectedMetal.name
          //price = selectedMetal.price?selectedMetal.price:1000
          componentType = 'metal';
        }
        else if(formData.components[i].stoneType){
          var selectedStone = stones.filter((stone)=> stone._id===formData.components[i].stoneType)[0];
          if (!selectedStone) {
            componentType = 'stone';
          } else {
          componentName = selectedStone.name
          var componentVariants = formData.components[i].stoneVariants;
          /*for (const [key, value] of Object.entries(formData.components[i])) {
            if(!["componentType","weight","noOfStones", "stoneType"].includes(key) && value){
              shortName.push(value)
            }
          }*/
          if(componentVariants){
            var priceDependentIds=[];
            for (const [key, value] of Object.entries(componentVariants)) {
              if(value){
                var selectedVariantGroup = (selectedStone.variants || []).filter((variant)=>variant.name===key)[0];
                if (!selectedVariantGroup || !Array.isArray(selectedVariantGroup.variants)) continue;
                var selectedVariant = selectedVariantGroup.variants.filter((variant)=>variant._id==value)[0]
                if (selectedVariant?.name) shortName.push(selectedVariant.name);
                if(selectedVariantGroup.priceDependant){
                  priceDependentIds.push(value);
                }
              }
            }
            var variantPrices = Array.isArray(selectedStone.variant_price) ? selectedStone.variant_price : [];
            var priceExists = variantPrices.findIndex((varPrice)=>{
              if (!varPrice || !Array.isArray(varPrice.variant_id)) return false;
              let subset = varPrice.variant_id.every(a => priceDependentIds.some(b => a === b));
              let sameLength = varPrice.variant_id.length === priceDependentIds.length;
              return subset && sameLength;
            });
            price = priceExists!=-1 ? variantPrices[priceExists].price : (selectedStone.price?selectedStone.price:1000)
            
          }
          //price = selectedStone.price?selectedStone.price:1000
          componentType = 'stone';
          }
        }
        if(componentName){
          if(!productComponents[i])
            compList[i] = { };
          else
            compList[i] = productComponents[i];

          compList[i].shortName = `${componentName} (${shortName.join(" - ")})`;
          if(formData.components[i]?.weight){
            compList[i].weight = `${formData.components[i]?.weight} ${formData.components[i]?.weightUnit}`;
            compList[i].weightInGm = formData.components[i]?.weightUnit=='gm'?formData.components[i]?.weight:formData.components[i]?.weight/5
          }
          compList[i].defaultPrice = price
          compList[i].componentType = componentType
        }
      }
      setProductComponents(compList);
    } else {
      setProductComponents([]);
    }
  }

  const updatePrice = (priceIndex) =>{
    const formData = form.getFieldsValue();
    const priceFormData = formData.variant_products[priceIndex];
    /* if(formData.making.priceType!= makingPriceType)
      setMakingPriceType(formData.making.priceType); */
    let totalPrice=0;
    let totalFinalPrice=0;
    var newFieldsValue = formData;
    if(formData.priceType=="distributed"){
      //newFieldsValue.priceComponents=[];
      var metalPriceComponents = priceFormData.metalDetails;
      metalPriceComponents?.forEach((priceComponent,index)=>{
        var prodComp = productMetalComponents[index];
        var compPriceType = priceComponent.priceType;
        if(compPriceType=="weight"){
          if(priceComponent.weight && prodComp.defaultPrice){
            priceComponent.price = parseFloat(priceComponent.weight)*parseFloat(prodComp.defaultPrice);
          }else{
            priceComponent.price = 0;
          }
        }
        var {price, finalPrice} = calculateRowPrice(priceComponent);
        totalPrice+=price;
        totalFinalPrice+=finalPrice;
        //newFieldsValue.priceComponents[index]={};
        newFieldsValue.variant_products[priceIndex].metalDetails[index].price = price;
        newFieldsValue.variant_products[priceIndex].metalDetails[index].finalPrice = finalPrice;
      })

      var diamondPriceComponents = priceFormData.diamondDetails;
      diamondPriceComponents?.forEach((priceComponent,index)=>{
        console.log("productDiamondComponents",productDiamondComponents);
        var prodComp = productDiamondComponents[index];
        var compPriceType = priceComponent.priceType;
        if(compPriceType=="weight"){
          if(priceComponent.weight && prodComp.defaultPrice){
            if(priceComponent.weightUnit == "ct")
              priceComponent.price = parseFloat(priceComponent.weight)*parseFloat(prodComp.defaultPrice);
            else{
              priceComponent.price = parseFloat(priceComponent.weight*5)*parseFloat(prodComp.defaultPrice);
            }
          }else{
            priceComponent.price = 0;
          }
        }        
        var {price, finalPrice} = calculateRowPrice(priceComponent);
        totalPrice+=price;
        totalFinalPrice+=finalPrice;
        //newFieldsValue.priceComponents[index]={};
        newFieldsValue.variant_products[priceIndex].diamondDetails[index].price = price;
        newFieldsValue.variant_products[priceIndex].diamondDetails[index].finalPrice = finalPrice;
      })

      var stonePriceComponents = priceFormData.stoneDetails;
      stonePriceComponents?.forEach((priceComponent,index)=>{
        var prodComp = productStoneComponents[index];
        var compPriceType = priceComponent.priceType;
        if(compPriceType=="weight"){
          if(priceComponent.weight && prodComp.defaultPrice){
            if(priceComponent.weightUnit == prodComp.weightUnit)
              priceComponent.price = parseFloat(priceComponent.weight)*parseFloat(prodComp.defaultPrice);
            else if(priceComponent.weightUnit=="gm" && prodComp.weightUnit=="ct"){
              priceComponent.price = parseFloat(priceComponent.weight*5)*parseFloat(prodComp.defaultPrice);
            }
            else if(priceComponent.weightUnit=="ct" && prodComp.weightUnit=="gm"){
              priceComponent.price = parseFloat(priceComponent.weight/5)*parseFloat(prodComp.defaultPrice);
            }
          }else{
            priceComponent.price = 0;
          }
        }
        else if(compPriceType=="stone"){
          if(priceComponent.noOfStones && prodComp.defaultPrice){
            priceComponent.price = parseFloat(priceComponent.noOfStones)*parseFloat(prodComp.defaultPrice);
          }else{
            priceComponent.price = 0;
          }
        }
        var {price, finalPrice} = calculateRowPrice(priceComponent);
        totalPrice+=price;
        totalFinalPrice+=finalPrice;
        //newFieldsValue.priceComponents[index]={};
        newFieldsValue.variant_products[priceIndex].stoneDetails[index].price = price;
        newFieldsValue.variant_products[priceIndex].stoneDetails[index].finalPrice = finalPrice;
      })

      var makingComponent = priceFormData.making;
      if (!makingComponent || typeof makingComponent !== "object" || Array.isArray(makingComponent)) {
        makingComponent = defaultMakingCharges();
        newFieldsValue.variant_products[priceIndex].making = makingComponent;
      }
      let makingPrice = makingComponent?.price?makingComponent?.price:0;
      if(makingComponent?.priceType == "weight"){
        var metalWeight =  metalPriceComponents?metalPriceComponents?.reduce(function (acc, obj) { return acc + obj.weight?obj.weight:0; }, 0):0;
        var makingRate = makingComponent.rate?makingComponent.rate:0;
        makingPrice = Math.round(makingRate*metalWeight);
        /* var metalComponentIndex = productComponents.findIndex((comp)=>comp.componentType=="metal");
        if(metalComponentIndex != -1){
          
        } */
      }
      else if(makingComponent?.priceType == "percent"){
        var metalTotalPrice =  metalPriceComponents?metalPriceComponents.reduce(function (acc, obj) { return acc + obj.price?obj.price:0; }, 0):0;
        var makingRate = makingComponent.rate?makingComponent.rate:0;
        makingPrice = Math.round(makingRate*metalTotalPrice/100)
        /* var metalComponentIndex = productComponents.findIndex((comp)=>comp.componentType=="metal");
        if(metalComponentIndex != -1){
          makingPrice = Math.round(makingRate*priceComponents[metalComponentIndex].price/100)
        } */
      }
      makingComponent.price = makingPrice;
      var {price, finalPrice} = calculateRowPrice(makingComponent);
      totalPrice+=price;
      totalFinalPrice+=finalPrice;
      //newFieldsValue.making = {}
      newFieldsValue.variant_products[priceIndex].making.price = price;
      newFieldsValue.variant_products[priceIndex].making.finalPrice = finalPrice;

      const hasComponentRows =
        (metalPriceComponents?.length > 0) ||
        (diamondPriceComponents?.length > 0) ||
        (stonePriceComponents?.length > 0);
      if (
        !hasComponentRows &&
        (Number(priceFormData.price) > 0 || Number(priceFormData.finalPrice) > 0)
      ) {
        totalPrice = Number(priceFormData.price) || 0;
        totalFinalPrice = Number(priceFormData.finalPrice) || totalPrice;
      }
    }
    else{
      totalPrice = priceFormData.price?priceFormData.price:0;
      var {price, finalPrice} = calculateRowPrice({
        price: priceFormData.price,
        discount: priceFormData.discount,
        discountType: priceFormData.discountType,
        finalPrice: priceFormData.finalPrice
      });
      totalFinalPrice+=finalPrice;
      //newFieldsValue.finalPrice = finalPrice;
    }
    const taxMeta = resolveTaxMeta(priceFormData);
    let gstAmount = 0;
    if (taxMeta.taxType || Number(taxMeta.taxValue) > 0) {
      gstAmount = calcTaxAmount(totalFinalPrice, taxMeta);
    } else if (priceFormData.gst != null && priceFormData.gst !== "") {
      gstAmount = parseInt(priceFormData.gst, 10) || 0;
    }
    var grandTotal = totalFinalPrice + gstAmount;
    newFieldsValue.variant_products[priceIndex].price = totalPrice;
    newFieldsValue.variant_products[priceIndex].finalPrice = totalFinalPrice;
    newFieldsValue.variant_products[priceIndex].taxType = taxMeta.taxType;
    newFieldsValue.variant_products[priceIndex].taxName = taxMeta.taxName;
    newFieldsValue.variant_products[priceIndex].taxValueType = taxMeta.taxValueType;
    newFieldsValue.variant_products[priceIndex].taxValue = taxMeta.taxValue;
    newFieldsValue.variant_products[priceIndex].gst = gstAmount;
    newFieldsValue.variant_products[priceIndex].grandTotal = grandTotal;
    console.log(newFieldsValue);
    form.setFieldsValue(newFieldsValue)
  }

  const calculateRowPrice = (row) =>{
    var price = row.price?row.price:0;
    var priceDiscount = row.discount;
    var priceDiscountType = row.discountType;
    let finalPrice = price;
    if(priceDiscount){
      if(priceDiscountType=="percent")
        finalPrice = parseInt(price*(1-(priceDiscount/100)));
      else {
        finalPrice= parseInt(price-priceDiscount)
      }
    }
    console.log("price", price, Math.round(price));
    return {
      price: Math.round(price),
      finalPrice: Math.round(finalPrice)
    }
  }
  
  return (
    <div>
      <Form
        layout = "vertical"
        form={form}
        name="add"
        onFinishFailed={onFinishFailed}
        onFinish={onSubmit}
        fields={fields}
        initialValues={initialValues}
        scrollToFirstError
      >
        <Form.Item name="_id" hidden={true}>
          <Input  />
        </Form.Item>
        <Form.Item name="productType" hidden initialValue={false}>
          <Input />
        </Form.Item>
        <Form.Item name="priceType" hidden initialValue="distributed">
          <Input />
        </Form.Item>
        <Card className="card" title={intl.messages["app.pages.product.addd"]}>
          <Row gutter={24}>
              <Col span={24}>
                <Form.Item
                  name="categories_id"
                  label={intl.messages["app.pages.common.category"]}
                  rules={[
                    {
                      required: true,
                      message: intl.messages["app.pages.common.pleaseFill"],
                    },
                  ]}
                >
                  <TreeSelect
                    style={{ width: "100%" }}
                    value={state.categories_id}
                    dropdownStyle={{ maxHeight: 400, overflow: "auto" }}
                    treeData={dataCategories}
                    placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                    treeDefaultExpandAll
                    filterOption={(input, option) =>
                      option.children.toLowerCase().indexOf(input.toLowerCase()) >= 0
                    }
                    filterSort={(optionA, optionB) =>
                      optionA.children
                        .toLowerCase()
                        .localeCompare(optionB.children.toLowerCase())
                    }
                    onChange={(newValue) => {
                      seTstate({ ...state, categories_id: newValue });
                    }}
                  />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={24}>
              <Col span={12}>
                <Form.Item
                  name="productName"
                  label="Product Name"
                  rules={[
                    {
                      required: true,
                      message: intl.messages["app.pages.common.pleaseFill"],
                    },
                  ]}
                >
                  <Input
                    onChange={(e) => {
                      const value = e.target.value;
                      seTstate({
                        ...state,
                        productName: value,
                      });
                    }}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="warranty" label="Product Warranty">
                  <InputNumber
                    addonAfter={
                      <Form.Item name="warrantyUnit" initialValue="years" noStyle>
                        <Select>
                          <Select.Option value="days">Days</Select.Option>
                          <Select.Option value="months">Months</Select.Option>
                          <Select.Option value="years">Years</Select.Option>
                        </Select>
                      </Form.Item>
                    }
                  />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="features">
                  <Checkbox.Group options={[
                    {label:"Best Seller",value:"bestSeller"},
                    {label:"New Arrival",value:"newArrival"},
                    // {label:"Virtual Try",value:"virtualTry"},
                    {label:"Premium Product",value:"premium"},
                    {label:"Featured Product",value:"featured"},
                    {label:"Customizable Product", value:"customizable"},
                  ]} />
                </Form.Item>
              </Col>
            </Row>

          <Form.Item
            name="description"
            label={intl.messages["app.pages.common.description"]}
            rules={[
              {
                required: true,
                message: intl.messages["app.pages.common.pleaseFill"],
              },
            ]}
          >
            <Editor form={form} fieldName="description" />
          </Form.Item>
          <Row gutter={24}>
           
           
           
            <Form.Item name="occassions" hidden initialValue={[]}>
              <Input type="hidden" />
            </Form.Item>
            <Form.Item name="promises" hidden initialValue={[]}>
              <Input type="hidden" />
            </Form.Item>
            <Col span={4}>
              <Form.Item name="shopFor" label="Shop For">
                <Select
                  mode="multiple"
                  allowClear
                  placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                >
                  <Select.Option value="men">Men</Select.Option>
                  <Select.Option value="women">Women</Select.Option>
                  <Select.Option value="kids">Kids</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Form.Item name="artificialReal" hidden initialValue="real">
              <Input type="hidden" />
            </Form.Item>
            {/*
            <Col span={18}>
              <Form.Item name="tags" label="Tags">
                <Select
                  mode="multiple"
                  allowClear
                  style={{ width: "100%" }}
                  options={tagList}
                  placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="note" label="Note">
                <Input addonBefore="Note: " />
              </Form.Item>
            </Col>
            */}
            <Col span={24}>
              <Form.Item name="certifications" label="Product Certifications">
                <Select
                  mode="multiple"
                  allowClear
                  style={{ width: "100%" }}
                  options={certificationList}
                  placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                />
              </Form.Item>
            </Col>
            {/*
            <Col span={24}>
              <Form.Item
                name="purchaseIncludes"
                label="Purchase Includes"
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <Select
                  mode="multiple"
                  allowClear
                  style={{ width: "100%" }}
                  options={purchaseIncludeList}
                  placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="productCare" label="Product Care">
                <Input.TextArea rows={3} />
              </Form.Item>
            </Col>
            */}
          </Row>
          <Divider />
         
        </Card>

        <Card className="card" title="Variant Components">
          <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
            Select one variant as <strong>Default</strong>. Its <strong>Final Price</strong> from Price Details is shown in the admin product list.
          </Text>
          <Form.List name="productMetalComponents">
            {(fields, { add, remove }) => {
              const typeOptions = buildTypeSelectOptions(metalsList);
              const activeType =
                productVariantType ||
                form.getFieldValue(["productMetalComponents", 0, "metalType"]);
              const typeLabel = resolveTypeKey(activeType, metals);
              const colorOptions = buildColorOptionsForTypeLabel(
                typeLabel,
                metalColorList,
              );
              const showPurity = activeType && !isArtificialTypeKey(activeType);
              const metalRows = form.getFieldValue("productMetalComponents") || [];

              return (
              <>
               
                {fields.map((field, i) => (
                  <>
                  <Form.Item name={[field.name, "_id"]} hidden={true}>
                    <Input  />
                  </Form.Item>
                  <Form.Item name={[field.name, "componentType"]} hidden={true} initialValue="metal">
                    <Input  />
                  </Form.Item>
                  <Form.Item name={[field.name, "isDefault"]} valuePropName="checked" hidden>
                    <Checkbox />
                  </Form.Item>
                  <Row gutter={12}>
                    <Col span={20}>
                      <Row gutter={12}>
                        <Col span={6}>
                          <Form.Item
                            name={[field.name, "metalType"]}
                            label="Type"
                            rules={
                              i === 0
                                ? [
                                    {
                                      required: true,
                                      message:
                                        intl.messages[
                                          "app.pages.common.pleaseFill"
                                        ],
                                    },
                                  ]
                                : []
                            }
                          >
                            <Select
                              style={{ width: "100%" }}
                              options={typeOptions}
                              disabled={i !== 0}
                              placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                              onChange={(value) => {
                                if (i === 0) syncProductVariantType(value);
                              }}
                            />
                          </Form.Item>
                        </Col>
                        {showPurity ? (
                          <Col span={6}>
                            <Form.Item
                              name={[field.name, "metalPurity"]}
                              label="Purity"
                              rules={[
                                {
                                  required: true,
                                  message:
                                    intl.messages["app.pages.common.pleaseFill"],
                                },
                              ]}
                            >
                              <Select
                                style={{ width: "100%" }}
                                options={metalPurityList[i] || metalPurityList[0] || []}
                                placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                                onChange={updateMetalComponents}
                              />
                            </Form.Item>
                          </Col>
                        ) : null}
                        <Col span={showPurity ? 6 : 12}>
                          <Form.Item
                            name={[field.name, "metalColor"]}
                            label="Color"
                            rules={[
                              {
                                required: true,
                                message:
                                  intl.messages["app.pages.common.pleaseFill"],
                              },
                            ]}
                          >
                            <Select
                              style={{ width: "100%" }}
                              options={colorOptions}
                              placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                              onChange={updateMetalComponents}
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={12} style={{ marginTop: 8 }}>
                        <Col span={8}>
                          <Form.Item
                            name={[field.name, "componentSize"]}
                            label="Size / note"
                            tooltip="Optional: e.g. band width, wire gauge, or length for this metal line."
                          >
                            <Input allowClear placeholder="e.g. 2mm, 18 inch" onBlur={updateMetalComponents} />
                          </Form.Item>
                        </Col>
                        <Col span={8}>
                          <Form.Item
                            name={[field.name, "componentQty"]}
                            label="Qty (pieces)"
                            initialValue={1}
                            rules={[
                              {
                                required: true,
                                message: intl.messages["app.pages.common.pleaseFill"],
                              },
                            ]}
                          >
                            <InputNumber min={0} style={{ width: "100%" }} onChange={updateMetalComponents} />
                          </Form.Item>
                        </Col>
                      </Row>
                    </Col>
                    <Col span={2} style={{ textAlign: "center" }}>
                      <div style={{ marginBottom: 8, fontSize: 12 }}>Default</div>
                      <Radio
                        checked={Boolean(metalRows[i]?.isDefault)}
                        onChange={() => setDefaultMetalComponentIndex(i)}
                        aria-label="Default variant"
                      />
                    </Col>
                    <Col span={2}>
                      <Button
                        type="danger"
                        size="small"
                        shape="circle"
                        className="variant-component-delete-btn"
                        disabled={i === 0 || fields.length === 1}
                        onClick={() => {
                          if (i === 0 || fields.length === 1) return;
                          const wasDefault = Boolean(metalRows[i]?.isDefault);
                          remove(field.name);
                          if (wasDefault) {
                            setTimeout(() => setDefaultMetalComponentIndex(0), 0);
                          }
                          updateMetalComponents();
                        }}
                        icon={<DeleteOutlined />}
                      />
                    </Col>
                  </Row>
                  
                  <Divider />
                </>
                ))}
                <Form.Item>
                  <Button
                    type="dashed"
                    onClick={() => {
                      const t =
                        productVariantType ||
                        form.getFieldValue([
                          "productMetalComponents",
                          0,
                          "metalType",
                        ]);
                      add({
                        componentQty: 1,
                        metalType: t,
                        isDefault: fields.length === 0,
                      });
                      const idx = fields.length;
                      if (t && !isArtificialTypeKey(t)) {
                        handleMetalChange(t, idx);
                      }
                    }}
                    icon={<PlusOutlined />}
                  >
                    Add
                  </Button>
                </Form.Item>
                <Divider />
              </>
            );
            }}
          </Form.List>
          
        </Card>

        <div style={{ display: "none" }} aria-hidden="true">
        <Card
          className="card"
          title="Diamond Components"
        >
          <Form.List name="productDiamondComponents">
            {(fields, { add, remove }) => (
              <>
               
                {fields.map((field, i) => (
                  <>
                  <Form.Item name={[field.name, "_id"]} hidden={true}>
                    <Input  />
                  </Form.Item>
                  
                  <Row gutter={12}>
                    <Col span={22}>
                      <Row gutter={12}>
                      <Form.List name={[field.name, "diamondVariants"]} key={i}>
                          {()=>(
                            <>
                              {diamondVariants?.map((diamondVariant,j)=>(
                                <Col span={6} key={diamondVariant._id}>
                                  <Form.List name={j}  key={j}>
                                    {()=>(
                                      <>
                                        <Form.Item name="variantMaster" hidden={true} initialValue={diamondVariant._id}>
                                          <Input />
                                        </Form.Item>
                                        <Form.Item name="variantValue" label={diamondVariant.name}>
                                          <Select
                                            style={{ width: "100%" }}
                                            options={diamondVariant.variants.map((variant)=>({label:variant.name,value:variant._id}))}
                                            placeholder="Select"
                                            onChange={updateDiamondComponents}
                                          />
                                        </Form.Item>
                                      </>
                                    )}
                                  </Form.List>
                                  
                                </Col>
                              ))}
                            </>
                          )}
                        </Form.List>
                        
                      </Row>
                      <Row gutter={12} style={{ marginTop: 8 }}>
                        <Col span={8}>
                          <Form.Item
                            name={[field.name, "componentSize"]}
                            label="Size / note"
                            tooltip="Optional: e.g. carat each, mm size, or lab note for this diamond line."
                          >
                            <Input allowClear placeholder="e.g. 0.5 ct each" onBlur={updateDiamondComponents} />
                          </Form.Item>
                        </Col>
                        <Col span={8}>
                          <Form.Item
                            name={[field.name, "componentQty"]}
                            label="Qty (pieces)"
                            initialValue={1}
                            rules={[
                              {
                                required: true,
                                message: intl.messages["app.pages.common.pleaseFill"],
                              },
                            ]}
                          >
                            <InputNumber min={0} style={{ width: "100%" }} onChange={updateDiamondComponents} />
                          </Form.Item>
                        </Col>
                      </Row>
                    </Col>
                    <Col span={2}>
                      <Button
                        type="primary"
                        size="sm"
                        shape="circle"
                        disabled={i === 0 || fields.length === 1}
                        onClick={() => {
                          if (i === 0 || fields.length === 1) return;
                          remove(field.name);
                          updateDiamondComponents();
                        }}
                        icon={<DeleteOutlined />}
                      />
                    </Col>
                  </Row>
                  <Divider />
                </>
                ))}
                <Form.Item>
                  <Button
                    type="dashed"
                    onClick={() => {
                      add({ componentQty: 1 });
                    }}
                    icon={<PlusOutlined />}
                  >
                    Add Diamond
                  </Button>
                </Form.Item>
                <Divider />
              </>
            )}
          </Form.List>
          
        </Card>
        </div>

        <div style={{ display: "none" }} aria-hidden="true">
        <Card
          className="card"
          title="Stone Components"
        >
          <Form.List name="productStoneComponents">
            {(fields, { add, remove }) => (
              <>
               
                {fields.map((field, i) => (
                  <>
                  <Form.Item name={[field.name, "_id"]} hidden={true}>
                    <Input  />
                  </Form.Item>
                  <Form.Item name={[field.name, "componentType"]} hidden={true} initialValue="stone">
                    <Input  />
                  </Form.Item>
                  <Form.Item name="componentType" hidden={true}>
                    <Input value="stone" />
                  </Form.Item>
                  <Row gutter={12}>
                    <Col span={22}>
                      <Row gutter={12}>
                        <Col span={6}>
                          <Form.Item 
                            name={[field.name, "stoneType"]} 
                            label="Stone Type"
                            rules={[
                              {
                                required: true,
                                message: intl.messages["app.pages.common.pleaseFill"],
                              },
                            ]}
                          >
                            <Select
                              style={{ width: "100%" }}
                              options={stonesList}
                              placeholder="Please Select Stone Type"
                              onChange={
                                (value)=>{
                                  handleStoneChange(value,i);
                                  updateStoneComponents();
                                }
                              }
                            />
                          </Form.Item>
                        </Col>
                        <Col span={6}>
                          <Form.Item name={[field.name, "stoneColor"]} fieldKey={0} label="Stone Color"
                            rules={[
                              {
                                required: true,
                                message: intl.messages["app.pages.common.pleaseFill"],
                              },
                            ]}
                          >
                            <Select
                              style={{ width: "100%" }}
                              options={stoneColorList}
                              placeholder={intl.messages["app.pages.common.pleaseSelect"]}
                            />
                          </Form.Item>
                        </Col>
                        <Form.List name={[field.name, "stoneVariants"]} key={i}>
                          {()=>(
                            <>
                              {stoneAttributes[i]?.map((stoneVariant,j)=>(
                                <Col span={6} key={stoneVariant._id}>
                                  <Form.List name={j}  key={j}>
                                    {()=>(
                                      <>
                                        <Form.Item name="variantMaster" hidden={true} initialValue={stoneVariant._id}>
                                          <Input />
                                        </Form.Item>
                                        <Form.Item name="variantValue" label={stoneVariant.name}>
                                          <Select
                                            style={{ width: "100%" }}
                                            options={stoneVariant.variants.map((variant)=>({label:variant.name,value:variant._id}))}
                                            placeholder="Select"
                                            onChange={updateStoneComponents}
                                          />
                                        </Form.Item>
                                      </>
                                    )}
                                  </Form.List>
                                  
                                </Col>
                              ))}
                            </>
                          )}
                        </Form.List>
                        
                      </Row>
                      <Row gutter={12} style={{ marginTop: 8 }}>
                        <Col span={8}>
                          <Form.Item
                            name={[field.name, "componentSize"]}
                            label="Size / note"
                            tooltip="Optional: e.g. stone size in mm or ct for this stone line."
                          >
                            <Input allowClear placeholder="e.g. 4mm, 1 ct" onBlur={updateStoneComponents} />
                          </Form.Item>
                        </Col>
                        <Col span={8}>
                          <Form.Item
                            name={[field.name, "componentQty"]}
                            label="Qty (pieces)"
                            initialValue={1}
                            rules={[
                              {
                                required: true,
                                message: intl.messages["app.pages.common.pleaseFill"],
                              },
                            ]}
                          >
                            <InputNumber min={0} style={{ width: "100%" }} onChange={updateStoneComponents} />
                          </Form.Item>
                        </Col>
                      </Row>
                    </Col>
                    <Col span={2}>
                      <Button
                        type="primary"
                        size="sm"
                        shape="circle"
                                    disabled={i === 0 || fields.length === 1}
                        onClick={() => {
                                      if (i === 0 || fields.length === 1) return;
                          remove(field.name);
                          updateStoneComponents();
                        }}
                        icon={<DeleteOutlined />}
                      />
                    </Col>
                  </Row>
                  <Divider />
                </>
                ))}
                <Form.Item>
                  <Button
                    type="dashed"
                    onClick={() => {
                      add({ componentQty: 1 });
                    }}
                    icon={<PlusOutlined />}
                  >
                    Add Stone
                  </Button>
                </Form.Item>
                <Divider />
              </>
            )}
          </Form.List>
          
        </Card>
        </div>

        {/* TEMP: hidden on add/edit per request */}
        <div style={{ display: "none" }}>
        <Card
          className="card"
          title="Product Certificate"
        >
          <Form.Item
            name="certificateImage"
            label={intl.messages["app.pages.common.image"]}
            valuePropName="fileList"
            getValueFromEvent={(e) =>
              Array.isArray(e?.fileList) ? e.fileList : []
            }
          >
            <Upload
              maxCount={1}
              beforeUpload={(file) => {
                const isAllowedType = ALLOWED_UPLOAD_MIME_TYPES.has(file.type);
                if (!isAllowedType) {
                  message.error(getUploadErrorMessage(file.type));
                  seTdisplaySave(false);
                  return Upload.LIST_IGNORE;
                }
                if (file.size > MAX_UPLOAD_SIZE_BYTES) {
                  message.error("File too large. Maximum size is 10 MB.");
                  seTdisplaySave(false);
                  return Upload.LIST_IGNORE;
                }
                seTdisplaySave(true);
                return false;
              }}
              showUploadList={{
                removeIcon: (
                  <DeleteOutlined onClick={() => seTdisplaySave(true)} />
                ),
              }}
            >
              <Button icon={<UploadOutlined />}>
                {" "}
                <IntlMessages id="app.pages.common.selectFile" />
              </Button>
            </Upload>
          </Form.Item>
          <div style={{textAlign: "left", paddingBottom:"10px"}}>
            <Text type="danger">allowed files: jpeg,png,jpg,gif, mp4, pdf, doc, docx</Text><br/>
            <Text type="danger">Maximum Size: 10 MB</Text><br/>
            <Text type="danger">Recomended Size: 400 X 300</Text><br/>
          </div>
          {
            state.certificateImage &&
            (() => {
              const src = resolveMediaSrc(state.certificateImage);
              if (!src) return null;
              if (/\.mp4(\?.*)?$/i.test(src)) {
                return (
                  <video controls width={300} style={{ display: "block" }}>
                    <source src={src} type="video/mp4" />
                  </video>
                );
              }
              if (/\.pdf(\?.*)?$/i.test(src)) {
                return (
                  <a href={src} target="_blank" rel="noreferrer">
                    View PDF
                  </a>
                );
              }
              if (/\.(doc|docx)(\?.*)?$/i.test(src)) {
                return (
                  <a href={src} target="_blank" rel="noreferrer">
                    Download document
                  </a>
                );
              }
              return <Image src={src} width={200} />;
            })()
          }
          
          
          <Form.Item
            name="description_certificate"
            label="Description"
          >
            <Input.TextArea rows={1} />
          </Form.Item>
        </Card>
        </div>

        {/* Product Type (single) + Price Type (distributed) — hidden; values sent on save */}

        {/* TEMP: hidden on add/edit per request */}
        <div style={{ display: "none" }}>
        <Card
          className="card"
          style={{ display: productType ? "" : "none" }}
          title="Product Variants"
        >
          <Form.List name="variants" style={{ width: "100%" }}>
            {(fields, { add, remove }) => (
              <>
                {fields.map((field, i) => (
                  <Row className="float-left w-full " key={i} gutter={[8, 8]}>
                    <Col xs={8}>
                      <Form.Item
                        {...field}
                        {...formItemLayout}
                        className="float-left w-full  mx-0 px-0"
                        name={[field.name, "master"]}
                        label={intl.messages["app.pages.common.variants"]}
                        fieldKey={[field.fieldKey, "variants"]}
                        value="Size"
                        hasFeedback
                        rules={[
                          {
                            message:
                              intl.messages["app.pages.common.confirmPassword"],
                          },
                          ({ getFieldValue }) => ({
                            validator(rule, value) {
                              console.log("value", value)
                              const item = getFieldValue("variants").filter(
                                (x) => x.master === value
                              );

                              if (!value || item.length <= 1) {
                                return Promise.resolve();
                              }
                              return Promise.reject(
                                intl.messages["app.pages.common.duplicate"]
                              );
                            },
                          }),
                        ]}
                      >
                        <Select
                          showSearch
                          options={dataVariants.options}
                          placeholder={
                            intl.messages["app.pages.common.searchVariant"]
                          }
                          optionFilterProp="children"
                          filterOption={(input, option) =>
                            option.label
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                          onChange={(selected) => {
                            const dataVariant = dataVariants.data.filter(
                              (x) => x._id === selected
                            );
                            const dataManipulate = [];
                            const datas = variantsOp.options;

                            for (const i in dataVariant[0].variants) {
                              dataManipulate.push({
                                label: dataVariant[0].variants[i].name,
                                value: dataVariant[0].variants[i]._id,
                              });
                            }
                            dataManipulate.sort((a,b)=>a.label.localeCompare(b.label))
                            datas[i] = dataManipulate;

                            seTvariantsOp({
                              options: datas,
                              data: dataVariant.variants,
                            });
                          }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={15}>
                      <Form.Item
                        {...field}
                        {...formItemLayout}
                        className="float-left w-full  mx-0 px-0"
                        label={intl.messages["app.pages.common.values"]}
                        name={[field.name, "selectedValues"]}
                        fieldKey={[field.fieldKey, "value"]}
                        rules={[
                          {
                            required: true,
                            message:
                              intl.messages["app.pages.common.pleaseFill"],
                          },
                        ]}
                      >
                        <Select
                          showSearch
                          mode="multiple"
                          showArrow
                          options={variantsOp.options[i]}
                          placeholder="Search Variant Name"
                          optionFilterProp="children"
                          filterOption={(input, option) =>
                            option.label
                              .toLowerCase()
                              .indexOf(input.toLowerCase()) >= 0
                          }
                          onChange={() => {
                            selectVariants();
                          }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={1}>
                      <Form.Item className="float-left">
                        <Button
                          type="primary"
                          shape="circle"
                          onClick={() => {
                            remove(field.name);
                            selectVariants();
                          }}
                          icon={<DeleteOutlined />}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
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
                    <IntlMessages id="app.pages.common.addVariant" />
                  </Button>
                </Form.Item>
                <Divider />
              </>
            )}
          </Form.List>

          
        </Card>
        </div>

        <Form.List name="variant_products">
            {() => (
              <>
                {variantCombinations.map((combinations, i) => (
                  <>
                    <Form.List name={i} key={i}>
                      {() => (
                        <>
                         <Card
                            className="card"
                            title={
                              <div>
                                <h5 className="float-left text-xl pr-2">Product Details</h5>
                              </div>
                            }
                          >
                          <div>
                          <Form.Item name="_id" hidden={true}>
                            <Input  />
                          </Form.Item>
                            <Row gutter={12}>
                              <Col span={8}>
                                <Form.Item
                                  name="productCode"
                                  label="Product Code"
                                  rules={[
                                    {
                                      required: true,
                                      message: intl.messages["app.pages.common.pleaseFill"],
                                    },
                                    { validator: checkUniqueProductCode },
                                    ({ getFieldValue }) => ({
                                      validator(rule, value) {
                                        
                                        const item = getFieldValue("variant_products").filter(
                                          (x) => x.productCode === value
                                        );
          
                                        if (item.length <= 1) {
                                          return Promise.resolve();
                                        }
                                        return Promise.reject(
                                          intl.messages["app.pages.common.duplicate"]
                                        );
                                      },
                                    }),
                                  ]}
                                >
                                  <Input />
                                </Form.Item>
                              </Col>
                              <Col span={8}>
                                <Form.Item name="totalWeight" label="Total Weight"
                                  rules={[
                                      {
                                        required: true,
                                        message: intl.messages["app.pages.common.pleaseFill"],
                                      },
                                    ]}
                                >
                                  <InputNumber
                                    addonAfter={
                                      <Form.Item name="totalWeightUnit" initialValue="gm" noStyle>
                                        <Select>
                                          <Select.Option value="gm">gm</Select.Option>
                                        </Select>
                                      </Form.Item>
                                    }
                                  />
                                </Form.Item>
                              </Col>
                              {!id ? (
                                <Col span={8}>
                                  <Form.Item
                                    name="vendor"
                                    label="Select Vendor"
                                    rules={[
                                      {
                                        required: true,
                                        message: intl.messages["app.pages.common.pleaseFill"],
                                      },
                                    ]}
                                  >
                                    <Select
                                      style={{ width: "100%" }}
                                      options={vendorList}
                                      placeholder="Select Vendor"
                                    />
                                  </Form.Item>
                                </Col>
                              ) : null}
                            </Row>
                            <Row gutter={12}>
                              <Col span={8}>
                                <Form.Item name="width" label="Product Width">
                                  <InputNumber
                                    style={{ width: "100%" }}
                                    addonAfter={
                                      <Form.Item name="widthUnit" initialValue="cm" noStyle>
                                        <Select>
                                          <Select.Option value="cm">cm</Select.Option>
                                          <Select.Option value="mm">mm</Select.Option>
                                        </Select>
                                      </Form.Item>
                                    }
                                  />
                                </Form.Item>
                              </Col>
                              <Col span={8}>
                                <Form.Item name="length" label="Product Length">
                                  <InputNumber
                                    style={{ width: "100%" }}
                                    addonAfter={
                                      <Form.Item name="lengthUnit" initialValue="cm" noStyle>
                                        <Select>
                                          <Select.Option value="cm">cm</Select.Option>
                                          <Select.Option value="mm">mm</Select.Option>
                                        </Select>
                                      </Form.Item>
                                    }
                                  />
                                </Form.Item>
                              </Col>
                              <Col span={8}>
                                <Form.Item name="height" label="Product Height">
                                  <InputNumber
                                    style={{ width: "100%" }}
                                    addonAfter={
                                      <Form.Item name="heightUnit" initialValue="cm" noStyle>
                                        <Select>
                                          <Select.Option value="cm">cm</Select.Option>
                                          <Select.Option value="mm">mm</Select.Option>
                                        </Select>
                                      </Form.Item>
                                    }
                                  />
                                </Form.Item>
                              </Col>
                            </Row>
                            <Form.Item name="ringSizeLabel" hidden>
                              <Input />
                            </Form.Item>
                            <Divider />
                          <div><Title level={3}>Price Details</Title></div>
                          <Row gutter={12}>
                            <Col span = {3}>
                              <Title level={5}>Particular</Title>
                            </Col>
                            <Col span = {3}>
                              <Title level={5}>Rate</Title>
                            </Col>
                            <Col span = {3}>
                              <Title level={5}>Weight</Title>
                            </Col>
                            <Col span = {3}>
                              <Title level={5}></Title>
                            </Col>
                            <Col span={3} style={{ display: "none" }}>
                              <Title level={5}>Price Type</Title>
                            </Col>
                            <Col span = {3}>
                              <Title level={5}>Price</Title>
                            </Col>
                            <Col span = {3}>
                              <Title level={5}>Discount</Title>
                            </Col>
                            <Col span = {3}>
                              <Title level={5}>Final Price</Title>
                            </Col>
                          </Row>
                          
                              <Form.List name="metalDetails">
                                {() => (
                                  <>
                                    {productMetalComponents?.map((field, j) => (
                                      <Form.List name={j} key={j}>
                                        {() => (
                                          <> 
                                          <Form.Item name="_id" hidden={true}>
                                            <Input  />
                                          </Form.Item>
                                          <Row gutter={12}>
                                            <Col span = {3}>
                                              {field.shortName}
                                              <Form.Item name="shortName" initialValue={field.shortName} hidden={true}>
                                                <Input />
                                              </Form.Item>
                                            </Col>
                                            <Col span = {3}>
                                              {
                                                field.defaultPrice &&
                                                `₹ ${field.defaultPrice}/gm`
                                              }
                                             
                                            </Col>
                                            <Col span={3}>
                                              {/* {field.weight} */}
                                              <Form.Item name="weight"
                                                rules={[
                                                  /* {
                                                    required: true,
                                                    message: intl.messages["app.pages.common.pleaseFill"],
                                                  }, */
                                                ]}
                                              >
                                                <InputNumber 
                                                  placeholder="Weight"
                                                  size="small"
                                                  onChange={()=>updatePrice(i)}
                                                  addonAfter={
                                                    <Form.Item name="weightUnit" initialValue="gm" noStyle onChange={()=>updatePrice(i)}>
                                                      <Select size="small">
                                                        <Option value="gm">gm</Option>
                                                      </Select>
                                                    </Form.Item>
                                                  }
                                                />
                                              </Form.Item>
                                            </Col>
                                            <Col span = {3}>
                                              
                                            </Col>
                                            <Col span={3} style={{ display: "none" }}>
                                              <Form.Item name="priceType" initialValue="fixed" hidden>
                                                <Input />
                                              </Form.Item>
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>
                                                  <Form.Item
                                                    name="price"
                                                    rules={[
                                                      {
                                                        required: true,
                                                        message: intl.messages["app.pages.common.pleaseFill"],
                                                      },
                                                    ]}
                                                  >
                                                    <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} onChange={()=>updatePrice(i)}/>
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>
                                                  <Form.Item name="discount" 
                                                    initialValue={0}
                                                    rules={[
                                                      {
                                                        required: true,
                                                        message: intl.messages["app.pages.common.pleaseFill"],
                                                      },
                                                    ]}
                                                  >
                                                    <InputNumber  
                                                      initialValue={0}
                                                      onChange={()=>updatePrice(i)}
                                                      size="small"
                                                      addonAfter={
                                                        <Form.Item name="discountType" initialValue="percent" noStyle>
                                                          <Select  onChange={()=>updatePrice(i)}>
                                                            <Select.Option value="percent">%</Select.Option>
                                                            <Select.Option value="fixed">Rs</Select.Option>
                                                          </Select>
                                                        </Form.Item>
                                                      }
                                                    />
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>  
                                                  <Form.Item
                                                    name="finalPrice"
                                                  >
                                                    <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} />
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                          </Row>
                                          </>
            )}
        </Form.List>
                                      
                                    ))}
                                  </>
                                )}
                              </Form.List>
                              <Form.List name="diamondDetails">
                                {() => (
                                  <>
                                    {productDiamondComponents?.map((field, j) => (
                                      <Form.List name={j} key={j}>
                                        {() => (
                                          <> 
                                          <Form.Item name="_id" hidden={true}>
                                            <Input  />
                                          </Form.Item>
                                          <Row gutter={12}>
                                            <Col span = {3}>
                                              {field.shortName}
                                              <Form.Item name="shortName" initialValue={field.shortName} hidden={true}>
                                                <Input />
                                              </Form.Item>
                                            </Col>
                                            <Col span = {3}>
                                              {
                                                field.defaultPrice &&
                                                `₹ ${field.defaultPrice}/ct`
                                              }
                                            </Col>
                                            <Col span={3}>
                                              {/* {field.weight} */}
                                              <Form.Item name="weight"
                                                /* rules={[
                                                  {
                                                    required: true,
                                                    message: intl.messages["app.pages.common.pleaseFill"],
                                                  },
                                                ]} */
                                              >
                                                <InputNumber 
                                                  placeholder="Weight"
                                                  size="small"
                                                  onChange={()=>updatePrice(i)}
                                                  addonAfter={
                                                    <Form.Item name="weightUnit" initialValue="ct" noStyle>
                                                      <Select  onChange={()=>updatePrice(i)} size="small">
                                                        <Option value="ct">ct</Option>
                                                      </Select>
                                                    </Form.Item>
                                                  }
                                                />
                                              </Form.Item>
                                            </Col>
                                            <Col span = {3}>
                                              <Form.Item name="noOfStones"
                                                rules={[
                                                  {
                                                    required: true,
                                                    message: intl.messages["app.pages.common.pleaseFill"],
                                                  },
                                                ]}
                                              >
                                                <InputNumber size="small" style={{width:"100%"}} placeholder="No. Of Stone"/>
                                              </Form.Item>
                                            </Col>
                                            <Col span={3} style={{ display: "none" }}>
                                              <Form.Item name="priceType" initialValue="fixed" hidden>
                                                <Input />
                                              </Form.Item>
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>
                                                  <Form.Item
                                                    name="price"
                                                    rules={[
                                                      {
                                                        required: true,
                                                        message: intl.messages["app.pages.common.pleaseFill"],
                                                      },
                                                    ]}
                                                  >
                                                    <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} onChange={()=>updatePrice(i)}/>
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>
                                                  <Form.Item name="discount" 
                                                    initialValue={0}
                                                    rules={[
                                                      {
                                                        required: true,
                                                        message: intl.messages["app.pages.common.pleaseFill"],
                                                      },
                                                    ]}
                                                  >
                                                    <InputNumber  
                                                      initialValue={0}
                                                      onChange={()=>updatePrice(i)}
                                                      size="small"
                                                      addonAfter={
                                                        <Form.Item name="discountType" initialValue="percent" noStyle>
                                                          <Select  onChange={()=>updatePrice(i)}>
                                                            <Select.Option value="percent">%</Select.Option>
                                                            <Select.Option value="fixed">Rs</Select.Option>
                                                          </Select>
                                                        </Form.Item>
                                                      }
                                                    />
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>
                                                  <Form.Item
                                                    name="finalPrice"
                                                  >
                                                    <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} />
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                          </Row>
                                          </>
                                        )}
                                      </Form.List>
                                      
                                    ))}
                                  </>
                                )}
                              </Form.List>
                              <Form.List name="stoneDetails">
                                {() => (
                                  <>
                                    {productStoneComponents?.map((field, j) => (
                                      <Form.List name={j} key={j}>
                                        {() => (
                                          <> 
                                          <Form.Item name="_id" hidden={true}>
                                            <Input  />
                                          </Form.Item>
                                          <Row gutter={12}>
                                            <Col span = {3}>
                                              {field.shortName}
                                              <Form.Item name="shortName" initialValue={field.shortName} hidden={true}>
                                                <Input />
                                              </Form.Item>
                                            </Col>
                                            <Col span = {3}>
                                              {
                                                field.defaultPrice &&
                                                `₹ ${field.defaultPrice}/${field.priceType=="stone"?"stone":field.weightUnit}`
                                              }
                                            </Col>
                                            <Col span={3}>
                                              {/* {field.weight} */}
                                              <Form.Item name="weight"
                                               /*  rules={[
                                                  {
                                                    required: true,
                                                    message: intl.messages["app.pages.common.pleaseFill"],
                                                  },
                                                ]} */
                                              >
                                                <InputNumber 
                                                  placeholder="Weight"
                                                  size="small"
                                                  onChange={()=>updatePrice(i)}
                                                  addonAfter={
                                                    <Form.Item name="weightUnit" initialValue="ct" noStyle>
                                                      <Select  onChange={()=>updatePrice(i)} size="small">
                                                        <Option value="gm">gm</Option>
                                                        <Option value="ct">ct</Option>
                                                      </Select>
                                                    </Form.Item>
                                                  }
                                                />
                                              </Form.Item>
                                            </Col>
                                            <Col span = {3}>
                                              <Form.Item name="noOfStones"
                                                rules={[
                                                  {
                                                    required: true,
                                                    message: intl.messages["app.pages.common.pleaseFill"],
                                                  },
                                                ]}
                                              >
                                                <InputNumber size="small" style={{width:"100%"}} placeholder="No. Of Stone" onChange={()=>updatePrice(i)}/>
                                              </Form.Item>
                                            </Col>
                                            <Col span={3} style={{ display: "none" }}>
                                              <Form.Item name="priceType" initialValue="fixed" hidden>
                                                <Input />
                                              </Form.Item>
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>
                                                  <Form.Item
                                                    name="price"
                                                    rules={[
                                                      {
                                                        required: true,
                                                        message: intl.messages["app.pages.common.pleaseFill"],
                                                      },
                                                    ]}
                                                  >
                                                    <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} onChange={()=>updatePrice(i)}/>
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>
                                                  <Form.Item name="discount" 
                                                    initialValue={0}
                                                    rules={[
                                                      {
                                                        required: true,
                                                        message: intl.messages["app.pages.common.pleaseFill"],
                                                      },
                                                    ]}
                                                  >
                                                    <InputNumber  
                                                      initialValue={0}
                                                      onChange={()=>updatePrice(i)}
                                                      size="small"
                                                      addonAfter={
                                                        <Form.Item name="discountType" initialValue="percent" noStyle>
                                                          <Select  onChange={()=>updatePrice(i)}>
                                                            <Select.Option value="percent">%</Select.Option>
                                                            <Select.Option value="fixed">Rs</Select.Option>
                                                          </Select>
                                                        </Form.Item>
                                                      }
                                                    />
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                            <Col span={3}>
                                              { priceType=="distributed" &&
                                                <>
                                                  <Form.Item
                                                    name="finalPrice"
                                                  >
                                                    <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} />
                                                  </Form.Item>
                                                </>
                                              }
                                              
                                            </Col>
                                          </Row>
                                          </>
                                        )}
                                      </Form.List>
                                      
                                    ))}
                                  </>
                                )}
                              </Form.List>
                          { priceType=="distributed" &&
                            <>
                              <Form.List name="making">
                                {() => (
                                  <> 
                                  <Row gutter={12}>
                                    <Col span = {3}>
                                      Making Charges
                                    </Col>
                                    <Col span={3}>
                                      {
                                        makingPriceType =="weight" && 
                                        <Form.Item name="rate" >
                                          <InputNumber size="small" addonAfter="/gm" onChange={()=>updatePrice(i)}/>
                                        </Form.Item>
                                      }
                                      {
                                        makingPriceType =="percent" && 
                                        <Form.Item name="rate">
                                          <InputNumber size="small" addonAfter="%" min={1} max={100} onChange={()=>updatePrice(i)} />
                                        </Form.Item>
                                      }
                                    </Col>
                                    <Col span={3}>
                                      
                                    </Col>
                                    <Col span={3}>
                                      
                                    </Col>
                                    <Col span={3} style={{ display: "none" }}>
                                      <Form.Item name="priceType" initialValue="fixed" hidden>
                                        <Input />
                                      </Form.Item>
                                    </Col>
                                    <Col span={3}>
                                      <Form.Item
                                        name="price"
                                      >
                                        <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} onChange={()=>updatePrice(i)}/>
                                      </Form.Item>
                                    </Col>
                                    <Col span={3}>
                                      <Form.Item name="discount" >
                                        <InputNumber 
                                          onChange={()=>updatePrice(i)} 
                                          size="small"
                                          addonAfter={
                                            <Form.Item name="discountType" initialValue="percent" noStyle>
                                              <Select size="small" onChange={()=>updatePrice(i)}>
                                                <Select.Option value="percent">%</Select.Option>
                                                <Select.Option value="fixed">Rs</Select.Option>
                                              </Select>
                                            </Form.Item>
                                          }
                                        />
                                      </Form.Item>
                                    </Col>
                                    <Col span={3}>
                                      <Form.Item
                                        name="finalPrice"
                                      >
                                        <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} />
                                      </Form.Item>
                                    </Col>
                                  </Row>
                                  </>
                                )}
                              </Form.List>
                              
                            </>
                          }
                          
                          
                          <Row gutter={12}>
                            <Col span = {3}>
                              Total Price
                            </Col>
                            <Col span={3}>
                              
                            </Col>
                            <Col span={3}>
                                      
                            </Col>
                            <Col span={3}>
                              
                            </Col>
                            <Col span={3}>
                              
                            </Col>
                            <Col span={3}>
                              <Form.Item
                                name="price"
                              >
                                <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} onChange={()=>updatePrice(i)} />
                              </Form.Item>
                            </Col>
                            <Col span={3}>
                              {
                                priceType=="fixed" &&
                                <Form.Item name="discount" >
                                  <InputNumber  
                                    onChange={()=>updatePrice(i)}
                                    addonAfter={
                                      <Form.Item name="discountType" initialValue="percent" noStyle>
                                        <Select  onChange={()=>updatePrice(i)} size="small">
                                          <Select.Option value="percent">%</Select.Option>
                                          <Select.Option value="fixed">Rs</Select.Option>
                                        </Select>
                                      </Form.Item>
                                    }
                                  />
                                </Form.Item>
                              }
                              
                            </Col>
                            <Col span={3}>
                              <Form.Item
                                name="finalPrice"
                              >
                                <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} />
                              </Form.Item>
                            </Col>
                          </Row>
                          <Row gutter={12} align="middle">
                            <Col span={3}>Tax type</Col>
                            <Col span={6}>
                              <Form.Item name="taxType" noStyle>
                                <Select
                                  size="small"
                                  allowClear
                                  placeholder="Select tax"
                                  options={taxTypesList}
                                  style={{ width: "100%" }}
                                  onChange={(taxTypeId) => {
                                    const fromList = taxTypesList.find(
                                      (t) => String(t.value) === String(taxTypeId ?? ""),
                                    );
                                    const formData = form.getFieldsValue();
                                    if (formData.variant_products?.[i]) {
                                      if (fromList) {
                                        formData.variant_products[i].taxName = fromList.name;
                                        formData.variant_products[i].taxValue = fromList.defaultValue;
                                        formData.variant_products[i].taxValueType = fromList.valueType;
                                      } else {
                                        formData.variant_products[i].taxName = undefined;
                                        formData.variant_products[i].taxValue = undefined;
                                      }
                                      form.setFieldsValue(formData);
                                    }
                                    updatePrice(i);
                                  }}
                                />
                              </Form.Item>
                            </Col>
                            <Col span={3}>
                              <Form.Item name="taxValue" noStyle>
                                <InputNumber
                                  size="small"
                                  min={0}
                                  style={{ width: "100%" }}
                                  onChange={() => updatePrice(i)}
                                  addonAfter={
                                    <Form.Item name="taxValueType" noStyle initialValue="percent">
                                      <Select size="small" onChange={() => updatePrice(i)} style={{ width: 52 }}>
                                        <Select.Option value="percent">%</Select.Option>
                                        <Select.Option value="fixed">₹</Select.Option>
                                      </Select>
                                    </Form.Item>
                                  }
                                />
                              </Form.Item>
                            </Col>
                            <Col span={3}>
                              <Form.Item name="taxName" hidden>
                                <Input />
                              </Form.Item>
                              <Form.Item name="gst" label="Tax (Rs.)" style={{ marginBottom: 0 }}>
                                <InputNumber
                                  size="small"
                                  addonBefore="Rs."
                                  style={{ width: "100%" }}
                                  onChange={() => syncGrandTotalFromTax(i)}
                                />
                              </Form.Item>
                            </Col>
                            <Col span={3}></Col>
                          </Row>
                          <Row gutter={12}>
                            <Col span = {3}>
                              Grand Total
                            </Col>
                            <Col span={3}></Col>
                            <Col span={3}></Col>
                            <Col span={3}></Col>
                            <Col span={3}></Col>
                            <Col span={3}></Col>
                            <Col span={3}></Col>
                            <Col span={3}>
                              <Form.Item
                                name="grandTotal"
                              >
                                <InputNumber size="small" addonBefore="Rs." style={{width:"100%"}} />
                              </Form.Item>
                            </Col>
                          </Row>
                          </div>
                          </Card>
                        </>
                      )}
                      
                    </Form.List>
                   
                    
                  </>
                  
                ))}
                <Divider />
              </>
            )}
          </Form.List>
        
          {/* TEMP: hidden on add/edit per request */}
          <div style={{ display: "none" }}>
          <Card
            className="card"
            title="Other Specifications">
              <Form.List name="otherSpecs">
                {(fields, { add, remove }) => (
                  <>
                  
                    {fields.map((field, i) => (
                      <>
                      <Form.Item name={[field.name, "_id"]} hidden={true}>
                        <Input  />
                      </Form.Item>
                      <Row gutter={12}>
                        <Col span={2}>
                          <Button
                            type="primary"
                            size="sm"
                            shape="circle"
                            onClick={() => {
                              remove(field.name);
                              updateMetalComponents();
                            }}
                            icon={<DeleteOutlined />}
                          />
                        </Col>
                        <Col span={22}>
                          <Form.Item name={[field.name, "heading"]} label="Specification Heading">
                            <Input  />
                          </Form.Item>
                        </Col>
                        
                      </Row>
                      


                      <Form.List name={[field.name, "specs"]} key={i}>
                        {(specFields, { add, remove }) => (
                          <>
                          
                            {specFields.map((specField, j) => (
                              <>
                              <Row gutter={12}>
                                <Col span={6}>
                                </Col>
                                <Col span={8}>
                                  <Form.Item name={[specField.name, "name"]} label="Name">
                                    <Input  />
                                  </Form.Item>
                                </Col>
                                
                                <Col span={8}>
                                  <Form.Item name={[specField.name, "value"]} label="Value">
                                    <Input  />
                                  </Form.Item>
                                </Col>
                                <Col span={2}>
                                  <Button
                                    type="primary"
                                    size="sm"
                                    shape="circle"
                                    onClick={() => {
                                      remove(specField.name);
                                    }}
                                    icon={<DeleteOutlined />}
                                  />
                                </Col>
                              </Row>
                            
                              
                            </>
                            ))}
                            <Form.Item>
                              <Button
                                type="dashed"
                                onClick={() => {
                                  add();
                                }}
                                icon={<PlusOutlined />}
                              >
                                Add More
                              </Button>
                            </Form.Item>
                            <Divider />
                          </>
                        )}
                      </Form.List>
                      
                      <Divider />
                    </>
                    ))}
                    <Form.Item>
                      <Button
                        type="dashed"
                        onClick={() => {
                          add();
                        }}
                        icon={<PlusOutlined />}
                      >
                        Add Specifications
                      </Button>
                    </Form.Item>
                    <Divider />
                  </>
                )}
              </Form.List>

          </Card>
          </div>

        <Card className="card">
          <Form.Item className="float-right">
            <Space>
              <Button type="primary" htmlType="submit" disabled={!displaySave}>
                Save
              </Button>
              <Button onClick={() => router.push("/products/list")}>Cancel</Button>
            </Space>
          </Form.Item>
        </Card>
      </Form>
    </div>
  );
};


export default Default;
