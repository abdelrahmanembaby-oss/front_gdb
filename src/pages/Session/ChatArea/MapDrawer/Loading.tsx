
const Loading = () => {
    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems: "center",
                width: "100%",
                height: "100%",
                backgroundColor: "rgba(255, 255, 255, 0.7)", // semi-transparent overlay
                position: "relative",
            }}
        >
            <div
                style={{
                    border: "6px solid #f3f3f3",
                    borderTop: "6px solid #3498db",
                    borderRadius: "50%",
                    width: 50,
                    height: 50,
                    animation: "spin 1s linear infinite",
                    marginBottom: 12,
                }}
            />
            <div style={{ fontSize: 16, fontWeight: 500, color: "#333" }}>
                Loading map...
            </div>
            <style>
                {`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}
            </style>
        </div>
    )
}

export default Loading
