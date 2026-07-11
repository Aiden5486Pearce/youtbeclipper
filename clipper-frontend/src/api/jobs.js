import { apiClient } from './client';

export async function submitYoutubeUrl(url, format = 'vertical', burnCaptions = false) {
  const { data } = await apiClient.post('/jobs/youtube', { url, format, burnCaptions });
  return data; // { jobId, status }
}

export async function submitUpload(file, format = 'vertical', burnCaptions = false, onUploadProgress) {
  const formData = new FormData();
  formData.append('video', file);
  formData.append('format', format);
  formData.append('burnCaptions', burnCaptions);

  const { data } = await apiClient.post('/jobs/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  });
  return data; // { jobId, status }
}

export async function getJob(jobId) {
  const { data } = await apiClient.get(`/jobs/${jobId}`);
  return data;
}

export async function listJobs() {
  const { data } = await apiClient.get('/jobs');
  return data;
}

// These are aliases for backward compatibility
export async function createYoutubeJob(data) {
  return submitYoutubeUrl(data.url, data.format, data.burnCaptions);
}

export async function createUploadJob(data) {
  return submitUpload(data.file, data.format, data.burnCaptions);
}

// Summary endpoints
export async function generateSummary(id) {
  const { data } = await apiClient.post(`/jobs/${id}/summary`);
  return data;
}

export async function getSummary(id) {
  const { data } = await apiClient.get(`/jobs/${id}/summary`);
  return data;
}

export async function downloadClip(clipId, suggestedFilename) {
  const response = await apiClient.get(`/clips/${clipId}/download`, {
    responseType: 'blob',
  });

  const url = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = suggestedFilename || 'clip.mp4';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}