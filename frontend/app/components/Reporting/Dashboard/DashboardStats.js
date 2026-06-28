import React, { useEffect, useState } from "react";
import { Row, Col } from "antd";
import { API_URL } from "../../../../config/config";
import IconWithTextCard from "../../DashboardData/IconWithTextCard"
import axios from "axios";
import useAdminOrderPlacedRefresh from "../../../../util/useAdminOrderPlacedRefresh";

const Page = ({
    dateFilter
}) => {

    const [repotingData, setReportingData] = useState(null);

    const getDataFc = () => {
      axios
        .post(API_URL + "/users/admindashboard",{
            startDate:dateFilter?.[0],
            endDate:dateFilter?.[1]
        })
        .then((response) => {
          if(response?.data?.success){
            setReportingData(response.data.stats)
          }
        })
        .catch((err) => console.log(err));
    };
  
    useEffect(() => {
      getDataFc();
    }, [dateFilter]);

    useAdminOrderPlacedRefresh(getDataFc);

    if(!repotingData){
      return <></>
    }

    return (
        <>
            <Row>
                <Col xl={8} lg={12} md={12} sm={12} xs={12} className="gx-col-full">
                    <IconWithTextCard variant="light" cardColor="cyan" icon="orders" iconColor="geekblue" title={repotingData.orders} subTitle="Total Orders"/>
                </Col>
                <Col xl={8} lg={12} md={12} sm={12} xs={12} className="gx-col-full">
                    <IconWithTextCard variant="light" cardColor="orange" icon="profile" iconColor="geekblue" title={repotingData.customers} subTitle="Total Customers"/>
                </Col>
                <Col xl={8} lg={12} md={12} sm={12} xs={12} className="gx-col-full">
                    <IconWithTextCard variant="light" cardColor="teal" icon="crm" iconColor="geekblue" title={repotingData.categories} subTitle="Total Categories"/>
                </Col>
                <Col xl={8} lg={12} md={12} sm={12} xs={12} className="gx-col-full">
                    <IconWithTextCard variant="light" cardColor="red" icon="product-list" iconColor="geekblue" title={repotingData.products} subTitle="Total Products"/>
                </Col>
                <Col xl={8} lg={12} md={12} sm={12} xs={12} className="gx-col-full">
                    <IconWithTextCard variant="light" cardColor="green" icon="tag" iconColor="geekblue" title={`₹ ${repotingData.discount ? repotingData.discount.toLocaleString("en-IN", {minimumFractionDigits:2, maximumFractionDigits:2}) : "0.00"}`} subTitle="Total Discount"/>
                </Col>
            </Row>
            
        </>
    );
};

export default Page;
