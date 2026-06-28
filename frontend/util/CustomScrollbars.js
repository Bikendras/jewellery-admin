import React from "react";
import { Scrollbars } from "react-custom-scrollbars-2";

const CustomScrollbars = (props) => (
  <Scrollbars
    {...props}
    universal
    autoHide={false}
    renderTrackHorizontal={(trackProps) => (
      <div
        {...trackProps}
        style={{ display: "none" }}
        className="track-horizontal"
      />
    )}
    renderTrackVertical={(trackProps) => (
      <div
        {...trackProps}
        className="track-vertical"
        style={{
          position: "absolute",
          width: 8,
          right: 2,
          bottom: 2,
          top: 2,
          borderRadius: 8,
          backgroundColor: "rgba(0,0,0,0.06)",
        }}
      />
    )}
    renderThumbVertical={(thumbProps) => (
      <div
        {...thumbProps}
        className="thumb-vertical"
        style={{
          borderRadius: 8,
          backgroundColor: "rgba(0,0,0,0.25)",
        }}
      />
    )}
  />
);

export default CustomScrollbars;
