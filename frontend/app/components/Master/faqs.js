import { useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL } from "../../../config/config";
import { useRouter } from "next/router";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";

import {
  Button,
  Card,
  message,
  Divider,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  TreeSelect,
  Collapse,
  Spin,
} from "antd";
const { Panel } = Collapse;
import func from "../../../util/helpers/func";
import { useIntl } from "react-intl";
import IntlMessages from "../../../util/IntlMessages";

const Faq = (props) => {
  const intl = useIntl();
  //var faqDetails = props?.details;
  const { user } = useSelector(({ login }) => login);
  const isAdminUser = Boolean(
    user &&
      user.isCustomer === false &&
      user.isStaff === false &&
      user.isManager === false,
  );
  const [form] = Form.useForm();

  const router = useRouter();
  const [faqDetails, setFaqDetails] = useState({});
  const [dataCategories, seTdataCategories] = useState([
    { label: "▣ Common Faqs", value: "" }
  ]);
  const [selectedCategory,setSelectedCategory] = useState("")
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingFaqs, setLoadingFaqs] = useState(true);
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

  const getDataCategory = () => {
    setLoadingCategories(true);
    axios
      .get(`${API_URL}/categories`)
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : [];
        if (rows.length > 0) {
          const data = func.getCategoriesTreeOptions(rows);
          data.unshift({
            label: "▣ Common Faqs",
            value: "",
          });
          seTdataCategories(data);
        }
      })
      .catch((err) => console.log(err))
      .finally(() => setLoadingCategories(false));
  };

  function getData() {
    setLoadingFaqs(true);
    axios
      .get(`${API_URL}/masters/faqs/${selectedCategory}`)
      .then((response) => {
        const faqRows = Array.isArray(response.data) ? response.data : [];
        var output = Object.entries({
          faqs: faqRows.length > 0 ? faqRows : [""],
        }).map(([name, value]) => ({
          name,
          value,
        }));

        setFaqDetails(output);
      })
      .catch((err) => {
        console.log(err);
        setFaqDetails(
          Object.entries({ faqs: [""] }).map(([name, value]) => ({
            name,
            value,
          }))
        );
      })
      .finally(() => setLoadingFaqs(false));
  }

  const onSubmit = (Data) => {
    if (!isAdminUser) {
      message.warning("Only admin can create, edit or delete product FAQs");
      return;
    }
    Data["created_user"] = { name: user.name, id: user.id };
    Data["typeId"] = selectedCategory;
    axios
      .post(`${API_URL}/masters/faqs/add`, Data)
      .then((res) => {
        if (res.data.master == "error") {
          message.error(
            "Faq not added" + res.data.messagge
          );
        } else {
          message.success("Faq Added");

          router.push("/masters/faqs/add");
        }
      })
      .catch((err) => console.log(err));
  };
  
  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  useEffect(() => {
    getDataCategory();
  }, []);

  useEffect(() => {
    getData();
  }, [selectedCategory]);

  const pageLoading = loadingCategories || loadingFaqs;

  return (
    <div>
      <Spin
        spinning={pageLoading}
        tip={intl.formatMessage({
          id: "app.pages.common.loadingList",
          defaultMessage: "Loading…",
        })}
      >
      <Card className="card" title={isAdminUser ? "Add Faq" : "Product Faqs"}>
        <Form
          layout="vertical"
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={isAdminUser ? onSubmit : undefined}
          fields={faqDetails}
          scrollToFirstError
          initialValues={{ faqs: [""] }}
        >
        <Form.Item
          label="Category"
        > 
          <TreeSelect
            style={{ width: "100%" }}
            dropdownStyle={{ maxHeight: 400, overflow: "auto" }}
            treeData={dataCategories}
            placeholder="Please select"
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
              //seTstate({ ...state, categories_id: newValue });
              setSelectedCategory(newValue);
            }}
            value={selectedCategory}
          />
        </Form.Item>
       
        <Divider />
              <Form.List name="faqs">
                {(fields, { add, remove }) => (
                  <>
                    <Collapse defaultActiveKey={[0]} className="faq-master-collapse">
                    {fields.map((field, i) => (
                      <>
                        
                        
                          <Panel 
                            className="mb-5"
                            header={
                              <Form.Item
                                {...field}
                                name={[field.name, "question"]}
                                fieldKey={[field.fieldKey, "question"]}
                                rules={[{ required: true, message: "Please fill this input."}]}
                                style={{width:"100%"}}
                              >
                                <Input placeHolder="Question" onClick={event => event.stopPropagation()}/>
                              </Form.Item>
                            }
                            extra={
                              isAdminUser ? (
                                <Form.Item className="float-left">
                                  <Button
                                    type="danger"
                                    className="faq-delete-btn"
                                    shape="circle"
                                    onClick={() => remove(field.name)}
                                    icon={<DeleteOutlined />}
                                  />
                                </Form.Item>
                              ) : null
                            }
                            key={i}
                          >
                            <Form.Item
                              name={[field.name, "_id"]}
                              hidden={true}
                            >
                              <Input />
                            </Form.Item>

                             <Form.Item
                              {...field}
                              label="Answer"
                              name={[field.name, "answer"]}
                              fieldKey={[field.fieldKey, "answer"]}
                              rules={[{ required: true, message: "Please fill this input."}]}
                            >
                              <Input.TextArea rows={1} placeHolder="Answer"/>
                            </Form.Item>
                          </Panel>                     
                      </>
                    ))}
                    </Collapse>
                    {isAdminUser ? (
                      <Form.Item className="float-right">
                        <Button
                          className="float-right"
                          type="dashed"
                          onClick={() => {
                            add();
                          }}
                          icon={<PlusOutlined />}
                        >
                          Add Faq
                        </Button>
                      </Form.Item>
                    ) : null}
                  </>
                )}
              </Form.List>
            <Divider />
          {isAdminUser ? (
            <Form.Item {...tailFormItemLayout}>
              <Button type="primary" htmlType="submit">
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

export default Faq;
