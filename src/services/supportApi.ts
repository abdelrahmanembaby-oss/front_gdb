import api from "@/axios/Axios";

export const submitSupportRequest = async (formData: FormData) => {
  const response = await api.post("/support-requests", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return response.data;
};