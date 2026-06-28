import { useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { API_URL, IMG_URL } from "../../../config/config";
import { useRouter } from "next/router";
import { DeleteOutlined, PlusOutlined, CheckOutlined, CloseOutlined, UploadOutlined } from "@ant-design/icons";
import moment from 'moment';
import {
  Upload,
  Image,
  Switch,
  Space,
  Button,
  Card,
  message,
  Divider,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Typography,
  DatePicker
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

import {WebSections} from "../../../config/homepage";

const Banner = ({ section, device }) => {
  const intl = useIntl();
  const [displaySave, seTdisplaySave] = useState(true);
  const [state, setState] = useState({});
  const [fields, setFields] = useState(
    Object.entries([]).map(([name, value]) => ({ name, value }))
  );
  
  const { user } = useSelector(({ login }) => login);
  const canView = canViewHomeContents(user);
  const canEdit = canEditHomeContents(user);
  const canAdd = canAddHomeContents(user);
  const canDelete = canDeleteHomeContents(user);
  const [form] = Form.useForm();

  const router = useRouter();

  // componentDidMount = useEffect
  useEffect(() => {}, []);

  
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
    axios
      .get(`${API_URL}/homeslider/getBanner/${device}/${section}`)
      .then((response) => {
        setState(response.data);
        setFields(
          response.data
            ? Object.entries(response.data).map(([name, value]) => ({ name, value }))
            : null
        );
      })
      .catch((err) => {
        const msg =
          err?.response?.data?.message?.messagge ||
          err?.response?.data?.messagge ||
          "Failed to load home contents";
        console.log(err);
        message.error(msg);
        setState({});
        setFields(null);
      });
  }

  const onSubmit = async (Data, { deleteOnly = false } = {}) => {
    if (!canEdit && !(deleteOnly && canDelete)) {
      message.error("You are not authorized to edit Home Contents");
      return;
    }
    Data["created_user"] = { name: user.name, id: user.id };
    Data["section"]= section;
    Data["device"]= device;
    axios
      .post(`${API_URL}/homeslider/addBanner/${device}/${section}`, Data)
      .then((res) => {
        if (res.data.master == "error") {
          message.error(
            "Not Updated" + res.data.messagge
          );
        } else {
          message.success("Updated");

          router.push(`/homePage/${device}/${section}`);
        }
      })
      .catch((err) => console.log(err));
  };

  const onFinishFailed = (errorInfo) => {
    console.log(errorInfo);
  };

  useEffect(()=>{
    getDataFc();
    
  },[])
  
  if (!canView) {
    return (
      <div style={{ padding: 32, textAlign: "center", color: "#999" }}>
        You are not authorized to view Home Contents
      </div>
    );
  }

  return (
    <div>
      <Card className="card" title={`Manage Stats`}>
        <Form
          layout="vertical"
          form={form}
          name="add"
          onFinishFailed={onFinishFailed}
          onFinish={onSubmit}
          fields={fields}
          scrollToFirstError
          initialValues={{stat:[""]}}
        >
            
              <Form.List name="stats">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((field, i) => (
                      <>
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
                              <InputNumber style={{width:"100%"}} disabled={!canEdit} />
                            </Form.Item>
                          </Col>
                          
                          <Col span={4}>
                            <Form.Item
                              {...field}
                              label="Name"
                              name={[field.name, "name"]}
                              fieldKey={[field.fieldKey, "name"]}
                            >
                              <Input readOnly={!canEdit} />
                            </Form.Item>
                          </Col>
                          
                          <Col span={8}>
                            <Form.Item
                              {...field}
                              label="Value"
                              name={[field.name, "value"]}
                              fieldKey={[field.fieldKey, "value"]}
                            >
                              <Input readOnly={!canEdit} />
                            </Form.Item>
                          </Col>
                          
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
                      </>
                    ))}
                
                    {canAdd ? (
                    <Form.Item className="float-right">
                        <Button
                            className="float-right"
                            type="dashed"
                            onClick={() => add()}
                            icon={<PlusOutlined />}
                        >
                            Add Stats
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
                disabled={!displaySave}
              >
                <IntlMessages id="app.pages.common.save" />
              </Button>
            </Form.Item>
          ) : null}
        </Form>
      </Card>
    </div>
  );
};

export default Banner;
