import { Toaster } from "react-hot-toast";

export default function CustomToaster() {
  return (
    <Toaster
      position="top-right"
      toastOptions={{
        duration: 4000,
        style: {
          background: "#ffffff",
          color: "#000000",
          border: "1px solid #e5e5e5",
          borderRadius: "4px",
          padding: "12px",
          fontSize: "14px",
        },
        success: {
          style: {
            background: "#f0fdf4",
            color: "#166534",
            borderColor: "#86efac",
          },
        },
        error: {
          style: {
            background: "#fef2f2",
            color: "#991b1b",
            borderColor: "#fca5a5",
          },
        },
      }}
    />
  );
}