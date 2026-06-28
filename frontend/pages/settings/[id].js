import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { useDispatch } from "react-redux";
import { API_URL, IMG_URL } from "../../config/config";
import { settings_r } from "../../redux/actions";
import router from "next/router";
import dynamic from "next/dynamic";
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  PlusOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  Upload,
  Space,
  Image,
  InputNumber,
  Button,
  Card,
  Spin,
  message,
  Divider,
  Col,
  Form,
  Input,
  Row,
  Select,
  Switch,
} from "antd";
import { useIntl } from "react-intl";
import IntlMessages from "../../util/IntlMessages";
const Editor = dynamic(() => import("../../app/components/Editor/index"));
const Default = () => {
  const intl = useIntl();
  const dispatch = useDispatch();
  const isAbsoluteUrl = (value) =>
    typeof value === "string" && /^https?:\/\//i.test(value);
  const resolveLogoSrc = (value) => {
    if (!value) return "";
    if (isAbsoluteUrl(value)) return value;
    return IMG_URL + value;
  };
  const [state, seTstate] = useState({});
  const [states, setStates] = useState([]);
  const [activeOffers, setActiveOffers] = useState([]);
  const [displaySave, seTdisplaySave] = useState(true);
  const [form] = Form.useForm();
  const { id } = router.query;
  const settingsFetchGen = useRef(0);
  const savingRef = useRef(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const SETTINGS_FORM_SKIP_KEYS = new Set([
    "_id",
    "__v",
    "createdAt",
    "updatedAt",
    "created_user",
    "image",
  ]);

  const buildFormValuesFromSettings = (data) => {
    if (!data || typeof data !== "object") return { image: [] };
    const values = {};
    for (const [key, value] of Object.entries(data)) {
      if (SETTINGS_FORM_SKIP_KEYS.has(key)) continue;
      values[key] = key === "cashOnDelivery" ? value !== false : value;
    }
    const img = data.image;
    if (img) {
      const url = resolveLogoSrc(img);
      values.image = [{ uid: "-1", name: "logo", status: "done", url }];
    } else {
      values.image = [];
    }
    return values;
  };

  const stopSaving = () => {
    savingRef.current = false;
    setSaving(false);
  };

  const fetchStatesMaster = () =>
    axios.get(`${API_URL}/masters/getStates`).then((response) => {
      if (response.data?.success) {
        setStates(response.data.result);
      }
    });

  const fetchActiveOffers = () =>
    axios.get(`${API_URL}/offers/getActiveOffers`).then((response) => {
      if (response.data) {
        setActiveOffers(response.data);
      }
    });

  function loadSettingsPage() {
    if (!id) return Promise.resolve();
    const gen = ++settingsFetchGen.current;
    setPageLoading(true);
    return Promise.all([
      axios.get(`${API_URL}/settings/${id}`),
      fetchStatesMaster().catch((err) => {
        console.log(err);
        message.error(err?.message || "Failed to load states");
      }),
      fetchActiveOffers().catch((err) => {
        console.log(err);
        message.error(err?.message || "Failed to load offers");
      }),
    ])
      .then(([settingsRes]) => {
        if (gen !== settingsFetchGen.current) return;
        const data = settingsRes?.data;
        seTstate(
          data
            ? { ...data, cashOnDelivery: data.cashOnDelivery !== false }
            : {},
        );
        form.setFieldsValue(buildFormValuesFromSettings(data));
      })
      .catch((err) => {
        if (gen !== settingsFetchGen.current) return;
        console.log(err);
        seTstate({});
        form.setFieldsValue({ image: [] });
      })
      .finally(() => {
        if (gen === settingsFetchGen.current) {
          setPageLoading(false);
        }
      });
  }

  useEffect(() => {
    loadSettingsPage();
  }, [id]);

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

  const onSubmit = (Data) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);

    (async () => {
      try {
        try {
          const logoFile =
            Data?.image?.file?.originFileObj ||
            Data?.image?.fileList?.[0]?.originFileObj ||
            Data?.image?.[0]?.originFileObj ||
            null;

          if (logoFile && state.image) {
            await axios.post(`${API_URL}/upload/deletelogoimage`, { path: state.image });
          }

          if (logoFile) {
            const formData = new FormData();
            formData.append("image", logoFile);
            const dataImage = await axios.post(
              `${API_URL}/upload/uploadlogoimage`,
              formData,
              { headers: { "Content-Type": "multipart/form-data" } }
            );
            const p = dataImage?.data?.path;
            Data["image"] = p && isAbsoluteUrl(p)
              ? p
              : String(p || "").replace(/\\/g, "/").replace("public/", "/");
          } else {
            Data["image"] = state.image;
          }
        } catch (err) {
          console.log(err);
          message.error("Logo upload failed. Check file type/size (max 10 MB).");
          return;
        }

        const res = await axios.post(`${API_URL}/settings/${id}`, Data);
        if (res.data.variant == "error") {
          message.error(
            intl.messages["app.pages.settings.notUpdated"] + res.data.messagge
          );
          return;
        }

        stopSaving();
        message.success(intl.messages["app.pages.settings.updated"]);

        const savedImage = Data.image;
        seTstate((prev) => ({ ...prev, image: savedImage }));
        if (savedImage) {
          const url = resolveLogoSrc(savedImage);
          form.setFieldsValue({
            image: [{ uid: "-1", name: "logo", status: "done", url }],
          });
        }
        dispatch(settings_r());
      } catch (err) {
        console.log(err);
      } finally {
        stopSaving();
      }
    })();
  };

  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  return (
    <div>
      <Spin
        spinning={pageLoading && !saving}
        tip={intl.formatMessage({
          id: "app.pages.common.loadingList",
          defaultMessage: "Loading…",
        })}
      >
      <Card
        className="card"
        title={intl.messages["app.pages.settings.settings"]}
      >
        <Form
          layout="vertical"
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          scrollToFirstError
        >
          <Row gutter={12}>
            <Col span={24}>
              <Form.Item label="Logo Image">
                {state.image ? (
                  <Image
                    key={state.image}
                    src={resolveLogoSrc(state.image)}
                    width={200}
                  />
                ) : null}
              </Form.Item>
              <Form.Item
                name="image"
                valuePropName="fileList"
                getValueFromEvent={(e) => e?.fileList}
              >
                <Upload
                  maxCount={1}
                  beforeUpload={(file) => {
                    const isJPG =
                      file.type === "image/jpeg" ||
                      file.type === "image/png" ||
                      file.type === "image/jpg" ||
                      file.type === "image/gif";
                    if (!isJPG) {
                      message.error(intl.messages["app.pages.common.onlyImage"]);
                      seTdisplaySave(false);
                      return Upload.LIST_IGNORE;
                    }
                    if (file.size > 10 * 1024 * 1024) {
                      message.error("Maximum size is 10 MB.");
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
                    Upload Logo
                  </Button>
                </Upload>
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="company"
                label={intl.messages["app.pages.common.company"]}
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="title"
                label={intl.messages["app.pages.common.title"]}
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="website"
                label={intl.messages["app.pages.settings.website"]}
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="taxnumber"
                label={intl.messages["app.pages.settings.taxNumber"]}
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <InputNumber style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="taxcenter"
                label={intl.messages["app.pages.settings.taxCenter"]}
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="gst"
                label="GST"
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <InputNumber min={1} max={100} addonAfter="%" style={{ width: "100%" }} />
              </Form.Item>
            </Col>

            <Col span={6}>
              <Form.Item
                name="price_icon"
                label={intl.messages["app.pages.product.priceIcon"]}
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
                extra="$,€,₺,USD,CAD"
              >
                <Input />
              </Form.Item>


            </Col>
            <Col span={6}>
              <Form.Item
                name="price_type"
                label={intl.messages["app.pages.product.priceType"]}
              >
                <Select
                  className=" w-full"
                  options={[
                    {
                      label: intl.messages["app.pages.product.start"],
                      value: true,
                    },
                    { label: intl.messages["app.pages.product.end"], value: false },
                  ]}
                  placeholder={intl.messages[" $20 or 20$"]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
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
                <Input.TextArea rows={3} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="keywords"
                label={intl.messages["app.pages.common.keywords"]}
                rules={[
                  {
                    required: true,
                    message: intl.messages["app.pages.common.pleaseFill"],
                  },
                ]}
              >
                <Input.TextArea rows={3} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Row gutter={[20]}>
                <Col md={4} className="text-end mt-2">
                  <h6>
                    <IntlMessages id="app.pages.common.email" />:
                  </h6>
                </Col>
                <Col md={20}>
                  <Form.List
                    label={intl.messages["app.pages.common.email"]}
                    name="email"
                    initialValue={[{ name: "", value: "" }]}
                  >
                    {(fields, { add, remove }) => (
                      <>
                        {fields.map((field) => (
                          <Space
                            key={field.key}
                            style={{
                              display: "flex-start",
                              alignItems: "flex-start",
                              marginBottom: 8,
                            }}
                            block
                            align="baseline"
                          >
                            <Form.Item
                              {...field}
                              label={intl.messages["app.pages.common.name"]}
                              className="float-left"
                              name={[field.name, "name"]}
                              fieldKey={[field.fieldKey, "name"]}
                              rules={[
                                {
                                  required: true,
                                  message:
                                    intl.messages[
                                    "app.pages.common.pleaseFill"
                                    ],
                                },
                              ]}
                              labelCol={24}
                              wrapperCol={24}
                            >
                              <Input />
                            </Form.Item>
                            <Form.Item
                              {...field}
                              className="float-left"
                              label={intl.messages["app.pages.common.values"]}
                              name={[field.name, "value"]}
                              fieldKey={[field.fieldKey, "value"]}
                              rules={[
                                {
                                  required: true,
                                  message:
                                    intl.messages[
                                    "app.pages.common.pleaseFill"
                                    ],
                                },
                              ]}
                              labelCol={24}
                              wrapperCol={24}
                            >
                              <Input />
                            </Form.Item>
                            <Form.Item className="float-left">
                              {fields.length > 1 ? (
                                <Button
                                  type="primary"
                                  shape="circle"
                                  onClick={() => remove(field.name)}
                                  icon={<DeleteOutlined />}
                                />
                              ) : null}
                            </Form.Item>
                          </Space>
                        ))}

                        <Form.Item
                          labelCol={24}
                          wrapperCol={24}
                          className="float-right w-full"
                        >
                          <Button
                            className="float-right w-full"
                            type="dashed"
                            onClick={() => {
                              add();
                            }}
                            icon={<PlusOutlined />}
                          >
                            <IntlMessages id="app.pages.settings.addSights" />
                          </Button>
                        </Form.Item>
                      </>
                    )}
                  </Form.List>
                </Col>
              </Row>
              <Divider />
            </Col>
            <Col span={12}>
              <Row gutter={[20]}>
                <Col md={4} className="text-end mt-2">
                  <h6>
                    <IntlMessages id="app.pages.common.address" />:
                  </h6>
                </Col>
                <Col md={20}>
                  <Form.List
                    name="address"
                    initialValue={[{ name: "", value: "" }]}
                  >
                    {(fields, { add, remove }) => (
                      <>
                        {fields.map((field) => (
                          <Space
                            key={field.key}
                            style={{
                              display: "flex-start",
                              alignItems: "flex-start",
                              marginBottom: 8,
                            }}
                            block
                            align="baseline"
                          >
                            <Form.Item
                              {...field}
                              label={intl.messages["app.pages.common.name"]}
                              className="float-left"
                              name={[field.name, "name"]}
                              fieldKey={[field.fieldKey, "name"]}
                              rules={[
                                {
                                  required: true,
                                  message:
                                    intl.messages[
                                    "app.pages.common.pleaseFill"
                                    ],
                                },
                              ]}
                              labelCol={24}
                              wrapperCol={24}
                            >
                              <Input />
                            </Form.Item>
                            <Form.Item
                              {...field}
                              className="float-left"
                              label={intl.messages["app.pages.common.values"]}
                              name={[field.name, "value"]}
                              fieldKey={[field.fieldKey, "value"]}
                              rules={[
                                {
                                  required: true,
                                  message:
                                    intl.messages[
                                    "app.pages.common.pleaseFill"
                                    ],
                                },
                              ]}
                              labelCol={24}
                              wrapperCol={24}
                            >
                              <Input />
                            </Form.Item>
                            <Form.Item className="float-left">
                              {fields.length > 1 ? (
                                <Button
                                  type="primary"
                                  shape="circle"
                                  onClick={() => remove(field.name)}
                                  icon={<DeleteOutlined />}
                                />
                              ) : null}
                            </Form.Item>
                          </Space>
                        ))}

                        <Form.Item
                          labelCol={24}
                          wrapperCol={24}
                          className="float-right w-full"
                        >
                          <Button
                            className="float-right w-full"
                            type="dashed"
                            onClick={() => {
                              add();
                            }}
                            icon={<PlusOutlined />}
                          >
                            <IntlMessages id="app.pages.settings.addSights" />
                          </Button>
                        </Form.Item>
                      </>
                    )}
                  </Form.List>
                </Col>
              </Row>
              <Divider />
            </Col>
            <Col span={12} className="border-end">
              <Row gutter={[20]}>
                <Col md={4} className="text-end mt-2">
                  <h6>
                    <IntlMessages id="app.pages.common.phone" />:
                  </h6>
                </Col>
                <Col md={20}>
                  <Form.List
                    name="phone"
                    label={intl.messages["app.pages.common.phone"]}
                    initialValue={[{ name: "", value: "" }]}
                  >
                    {(fields, { add, remove }) => (
                      <>
                        {fields.map((field) => (
                          <Space
                            key={field.key}
                            style={{
                              display: "flex-start",
                              alignItems: "flex-start",
                              marginBottom: 8,
                            }}
                            block
                            align="baseline"
                          >
                            <Form.Item
                              {...field}
                              label={intl.messages["app.pages.common.name"]}
                              className="float-left"
                              name={[field.name, "name"]}
                              fieldKey={[field.fieldKey, "name"]}
                              rules={[
                                {
                                  required: true,
                                  message:
                                    intl.messages[
                                    "app.pages.common.pleaseFill"
                                    ],
                                },
                              ]}
                              labelCol={24}
                              wrapperCol={24}
                            >
                              <Input />
                            </Form.Item>
                            <Form.Item
                              {...field}
                              className="float-left"
                              label={intl.messages["app.pages.common.values"]}
                              name={[field.name, "value"]}
                              fieldKey={[field.fieldKey, "value"]}
                              rules={[
                                {
                                  required: true,
                                  message:
                                    intl.messages[
                                    "app.pages.common.pleaseFill"
                                    ],
                                },
                              ]}
                              labelCol={24}
                              wrapperCol={24}
                            >
                              <Input />
                            </Form.Item>
                            <Form.Item className="float-left">
                              {fields.length > 1 ? (
                                <Button
                                  type="primary"
                                  shape="circle"
                                  onClick={() => remove(field.name)}
                                  icon={<DeleteOutlined />}
                                />
                              ) : null}
                            </Form.Item>
                          </Space>
                        ))}

                        <Form.Item
                          labelCol={24}
                          wrapperCol={24}
                          className="float-right w-full"
                        >
                          <Button
                            className="float-right w-full"
                            type="dashed"
                            onClick={() => {
                              add();
                            }}
                            icon={<PlusOutlined />}
                          >
                            <IntlMessages id="app.pages.settings.addSights" />
                          </Button>
                        </Form.Item>
                      </>
                    )}
                  </Form.List>
                </Col>
              </Row>

            </Col>
            

            <Col span={24}>
              <Divider />
              <Row>
                <Col span={6}>
                  <Form.Item
                    name="companyGst"
                    label="Company GST Number"
                    rules={[
                      {
                        required: true,
                        message: intl.messages["app.pages.common.pleaseFill"],
                      },
                    ]}
                  >
                    <Input />
                  </Form.Item>
                </Col>
                <Col span={6}>
                  <Form.Item
                    name="panNumber"
                    label="Company PAN"
                    rules={[
                      {
                        required: true,
                        message: intl.messages["app.pages.common.pleaseFill"],
                      },
                    ]}
                  >
                    <Input />
                  </Form.Item>
                </Col>
                <Col span={6}>
                  <Form.Item
                    name="companyState"
                    label="Company State"
                    rules={[
                      {
                        required: true,
                        message: intl.messages["app.pages.common.pleaseFill"],
                      },
                    ]}
                  >
                    <Select
                      className=" w-full"
                      options={states.map((stateData)=>{return{label:stateData.name, value: stateData._id}})}
                    />
                  </Form.Item>
                  
                </Col>
                <Col span={6}>
                  <Form.Item
                    name="companyPoNo"
                    label="Company PO NO"
                    rules={[
                      {
                        required: true,
                        message: intl.messages["app.pages.common.pleaseFill"],
                      },
                    ]}
                  >
                    <Input />
                  </Form.Item>
                </Col>
                <Col span={6}>
                  <Form.Item
                    name="invoiceCompanyName"
                    label="Company Name on Invoice"
                    rules={[
                      {
                        required: true,
                        message: intl.messages["app.pages.common.pleaseFill"],
                      },
                    ]}
                  >
                    <Input />
                  </Form.Item>
                </Col>
                <Col span={18}>
                  <Form.Item
                    name="invoiceCompanyAddress"
                    label="Company Address on Invoice"
                    rules={[
                      {
                        required: true,
                        message: intl.messages["app.pages.common.pleaseFill"],
                      },
                    ]}
                  >
                    <Input />
                  </Form.Item>
                </Col>
                <Col span={24}>
                  <Form.Item
                    name="invoiceCertifyText"
                    label="Invoice Certification Text"
                    rules={[
                      {
                        required: true,
                        message: intl.messages["app.pages.common.pleaseFill"],
                      },
                    ]}
                  >
                    <Input.TextArea rows={2} />
                  </Form.Item>
                </Col>
                <Col span={24}>
                  <Form.Item
                    name="invoiceBottomText"
                    label="Invoice Bottom Text"
                    rules={[
                      {
                        required: true,
                        message: intl.messages["app.pages.common.pleaseFill"],
                      },
                    ]}
                  >
                    <Input.TextArea rows={2} />
                  </Form.Item>
                </Col>

                <Divider />
                <Col span={8}>
                  <Form.Item
                    name="referralAmount"
                    label="Referral Reward"
                  >
                    <InputNumber min={0}  addonBefore="₹" style={{ width: "100%" }} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item
                    name="refereeAmount"
                    label="Referee Reward"
                  >
                    <InputNumber min={0} addonBefore="₹" style={{ width: "100%" }} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item
                    name="shippingCartValue"
                    label="Shipping charge minimum cart value"
                  >
                    <InputNumber min={0} addonBefore="₹" style={{ width: "100%" }} />
                  </Form.Item>
                </Col>
                <Col span={24}>
                  <Form.Item
                    name="cashOnDelivery"
                    label="Cash on Delivery"
                    valuePropName="checked"
                  >
                    <Switch
                      checkedChildren={<CheckOutlined />}
                      unCheckedChildren={<CloseOutlined />}
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Divider />
              <h2>Top Offer Management</h2>
              <Row>
                  <Col span={8}>
                    <Form.Item
                      name="topOfferText"
                      label="Offer Text"
                      rules={[
                        {
                          required: true,
                          message: intl.messages["app.pages.common.pleaseFill"],
                        },
                      ]}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item
                      name="topOffer"
                      label="Select Offer"
                    >
                      <Select
                        className=" w-full"
                        options={activeOffers.map((offer)=>{return{label:offer.name, value: offer._id}})}
                        allowClear={true}
                      />
                    </Form.Item>
                  </Col>
              </Row>
              <Divider />
              <h2>Below Banner Offer Management</h2>
              <Row>
                  <Col span={8}>
                    <Form.Item
                      name="belowBannerOfferText1"
                      label="Offer Text 1"
                      rules={[
                        {
                          required: true,
                          message: intl.messages["app.pages.common.pleaseFill"],
                        },
                      ]}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item
                      name="belowBannerOfferText2"
                      label="Offer Text 2"
                      rules={[
                        {
                          required: true,
                          message: intl.messages["app.pages.common.pleaseFill"],
                        },
                      ]}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item
                      name="belowBannerOffer"
                      label="Select Offer"
                    >
                      <Select
                        className=" w-full"
                        options={activeOffers.map((offer)=>{return{label:offer.name, value: offer._id}})}
                        allowClear={true}
                      />
                    </Form.Item>
                  </Col>
              </Row>
              <Divider />
              <h2>Footer Offer Management</h2>
              <Row>
                  <Col span={8}>
                    <Form.Item
                      name="footerOfferText1"
                      label="Offer Heading"
                      rules={[
                        {
                          required: true,
                          message: intl.messages["app.pages.common.pleaseFill"],
                        },
                      ]}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item
                      name="footerOfferText2"
                      label="Offer Text"
                      rules={[
                        {
                          required: true,
                          message: intl.messages["app.pages.common.pleaseFill"],
                        },
                      ]}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item
                      name="footerOffer"
                      label="Select Offer"
                    >
                      <Select
                        className=" w-full"
                        options={activeOffers.map((offer)=>{return{label:offer.name, value: offer._id}})}
                        allowClear={true}
                      />
                    </Form.Item>
                  </Col>
              </Row>
            </Col>

            <Col span={24}>
              <Divider />
              <Form.Item
                name="return_exchange_clause"
                label="Return Exchange Clause"
              >
                <Input.TextArea rows={5} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Divider />
              <Form.Item
                name="shipping_policy"
                label="Shipping Policies"
              >
                <Editor form={form} fieldName="shipping_policy" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Divider />
              <Form.Item
                name="return_policy"
                label="Return Policies"
              >
                <Editor form={form} fieldName="return_policy" />
              </Form.Item>
            </Col>
          </Row>


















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
        </Form>
      </Card>
      </Spin>
    </div>
  );
};
export default Default;
