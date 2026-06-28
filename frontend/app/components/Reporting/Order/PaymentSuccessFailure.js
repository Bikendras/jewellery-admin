import React, { useEffect, useMemo, useState } from "react";
import { Row, Col, Radio } from "antd";
import axios from "axios";
import Metrics from "../../Metrics";
import { API_URL } from "../../../../config/config";
import useAdminOrderPlacedRefresh from "../../../../util/useAdminOrderPlacedRefresh";

const Page = ({ startDate = null, endDate = null }) => {
  const [reportingData, setReportingData] = useState(null);
  const [selectedType, setSelectedType] = useState("success");

  const getDataFc = () => {
    axios
      .post(API_URL + "/users/admindashboard", { startDate, endDate })
      .then((response) => {
        if (response?.data?.success) {
          setReportingData(response.data.stats || {});
        }
      })
      .catch((err) => console.log(err));
  };

  useEffect(() => {
    getDataFc();
  }, [startDate, endDate]);

  useAdminOrderPlacedRefresh(getDataFc);

  const cardData = useMemo(() => {
    const successCount = Number(reportingData?.paymentSuccessCount || 0);
    const failureCount = Number(reportingData?.paymentFailureCount || 0);
    const successRate = Number(reportingData?.paymentSuccessRate || 0);
    const failureRate = Number(reportingData?.paymentFailureRate || 0);

    if (selectedType === "failure") {
      return {
        title: `${failureRate.toFixed(2)}%`,
        subtitle: `Failures: ${failureCount}`,
        titleClass: "gx-chart-down",
      };
    }

    return {
      title: `${successRate.toFixed(2)}%`,
      subtitle: `Success: ${successCount}`,
      titleClass: "gx-chart-up",
    };
  }, [reportingData, selectedType]);

  if (!reportingData) {
    return <></>;
  }

  return (
    <Metrics styleName={`gx-card-full`} title="Payment Success/Failure">
      <Row>
        <Col span={24}>
          <div className="gx-px-4 gx-pt-2 gx-pb-3">
            <Radio.Group
              value={selectedType}
              size="small"
              buttonStyle="solid"
              onChange={(event) => setSelectedType(event.target.value)}
            >
              <Radio.Button value="success">Success</Radio.Button>
              <Radio.Button value="failure">Failure</Radio.Button>
            </Radio.Group>
          </div>
        </Col>
        <Col span={24}>
          <div className="gx-pb-4 gx-pl-4">
            <h2 className={`gx-fs-xxxl gx-font-weight-medium gx-mb-1 ${cardData.titleClass}`}>
              {cardData.title}
            </h2>
            <p className="gx-mb-0 gx-text-grey">
              {cardData.subtitle} | Total: {Number(reportingData?.orders || 0)}
            </p>
          </div>
        </Col>
      </Row>
    </Metrics>
  );
};

export default Page;
