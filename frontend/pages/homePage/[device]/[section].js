import { useRouter } from "next/router";
import { Spin } from "antd";
import Banner from "../../../app/components/HomePage/banner";

const BannerMaster = () => {
  const router = useRouter();
  const { section, device } = router.query;

  if (!router.isReady) {
    return (
      <div style={{ padding: 48, textAlign: "center" }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <Banner
      key={`${device}-${section}`}
      section={section}
      device={device}
    />
  );
};

export default BannerMaster;
