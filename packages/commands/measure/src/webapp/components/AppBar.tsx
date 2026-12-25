import React from "react";

export const AppBar = ({ children }: { children: React.ReactNode }) => {
  return (
    <header className="w-full bg-card border-b border-line">
      <div
        style={{
          flexDirection: "row",
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          rowGap: 10,
          padding: 10,
        }}
      >
        {children}
      </div>
    </header>
  );
};
