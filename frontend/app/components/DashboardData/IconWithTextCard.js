import React from "react";

import Widget from "../../components/Widget/index";

const CARD_ICON_BG_COLORS = {
  cyan: "#22c7d0",
  orange: "#ff9800",
  teal: "#1ecfa6",
  red: "#ff2d2d",
  green: "#22c55e",
};

const IconWithTextCard = ({
  cardColor,
  icon,
  title,
  subTitle,
  iconColor,
  variant = "filled",
  className = "",
}) => {
  if (variant === "light") {
    const iconBgColor = CARD_ICON_BG_COLORS[cardColor] || "#22c7d0";
    return (
      <Widget styleName={`gx-card-full gx-p-3 dashboard-light-stat-card ${className}`}>
        <div className="gx-media gx-align-items-center gx-flex-nowrap dashboard-light-stat-content">
          <div className="dashboard-light-stat-icon-wrap" style={{ backgroundColor: iconBgColor }}>
            <i className={`icon icon-${icon} gx-fs-icon-lg`} />
          </div>
          <div className="gx-media-body">
            <h1 className="gx-fs-xxl gx-font-weight-semi-bold gx-mb-1 dashboard-light-stat-title">{title}</h1>
            <p className="gx-mb-0 dashboard-light-stat-subtitle">{subTitle}</p>
          </div>
        </div>
      </Widget>
    );
  }

  return (
    <Widget styleName={`gx-card-full gx-p-3 gx-bg-${cardColor} gx-text-white ${className}`}>
      <div className="gx-media gx-align-items-center gx-flex-nowrap">
        <div className="gx-mr-2 gx-mr-xxl-3">
          <i className={`icon icon-${icon} gx-fs-icon-lg`}/>
        </div>
        <div className="gx-media-body">
          <h1 className="gx-fs-xxl gx-font-weight-semi-bold gx-mb-1 gx-text-white">{title}</h1>
          <p className="gx-mb-0">{subTitle}</p>
        </div>
      </div>
    </Widget>
  );
};

export default IconWithTextCard;
