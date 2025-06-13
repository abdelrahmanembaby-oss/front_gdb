export async function generateGISResponse(prompt: string) {
  const response = await fetch("http://127.0.0.1:8000/api/generate/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ prompt })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Something went wrong");
  }

  const data = await response.json();
  return data.response;
}
