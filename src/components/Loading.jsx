// src/components/Loading.jsx
import React from "react";

const Loading = () => {
  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{ background: "#0b0f2b" }}
    >
      <p
        className="text-sm"
        style={{ color: "#b0b0ff", letterSpacing: "1px" }}
      >
        Loading...
      </p>
    </div>
  );
};

export default Loading;
