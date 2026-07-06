import axios from "axios";

const BASE_URL = "http://localhost:8000";

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 120000, // 120s — Google Search Grounding pipeline can take 20-30s
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor to attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers["Authorization"] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to format errors
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.detail || error.message || "An error occurred";
    return Promise.reject(message);
  }
);

// ── API Endpoints ──────────────────────────────────────────────────

/** Health Check */
export const healthCheck = () => api.get("/api/health");

/** List Seekers */
export const listSeekers = () => api.get("/api/seekers");

/** Get Redacted Profile */
export const getRedactedProfile = (id) => api.get(`/api/seekers/${id}/profile`);

/** Get Dashboard Info (Saved properties, saved searches, notifications, privacy status) */
export const getDashboardData = (seekerId) => api.get(`/api/seekers/${seekerId}/dashboard`);

/** Save a Property listing to Seeker profile */
export const saveProperty = (seekerId, propertyData) =>
  api.post(`/api/seekers/${seekerId}/save-property`, { property_data: propertyData });

/** Unsave a Property */
export const unsaveProperty = (seekerId, propertyId) =>
  api.post(`/api/seekers/${seekerId}/unsave-property/${propertyId}`);

/** Save a Search Query */
export const saveSearch = (seekerId, query) =>
  api.post(`/api/seekers/${seekerId}/save-search`, { query });

/** Search properties (Google Search Grounding pipeline) */
export const searchProperties = (query, sessionId) =>
  api.post("/api/search", { query, session_id: sessionId });

/** Find compatible seekers (Redacted co-seekers list) */
export const findMatches = (seekerId, message, sessionId) =>
  api.post("/api/match", {
    seeker_id: seekerId,
    message: message || "Find me compatible flatmates.",
    session_id: sessionId,
  });

/** Connect Request (Consent initialization) */
export const sendConsent = (requesterId, targetId) =>
  api.post("/api/consent", { requester_id: requesterId, target_id: targetId });

/** Reveal profile contact details (requires mutual consent) */
export const revealProfile = (requesterId, targetId) =>
  api.post("/api/reveal", { requester_id: requesterId, target_id: targetId });

/** AI Floating Concierge Assistant Chat */
export const sendChatMessage = (message, sessionId, currentSeekerId) =>
  api.post("/api/chat", {
    message,
    session_id: sessionId,
    current_seeker_id: currentSeekerId || null,
  });

/** Register a new user */
export const register = (registerData) =>
  api.post("/api/auth/register", registerData);

/** Login a user */
export const login = (email, password) =>
  api.post("/api/auth/login", { email, password });

/** Get current user's profile */
export const getProfile = () =>
  api.get("/api/auth/profile");

/** Update current user's profile details */
export const updateProfile = (profileData) =>
  api.put("/api/auth/profile", profileData);

/** Get incoming connection requests */
export const getIncomingRequests = () => api.get("/api/incoming-requests");

/** Get list of chat groups */
export const getChats = () => api.get("/api/chats");

/** Get messages in a chat */
export const getChatMessages = (chatId) => api.get(`/api/chats/${chatId}/messages`);

/** Send a message to a chat group */
export const sendGroupMessage = (chatId, text) => api.post(`/api/chats/${chatId}/messages`, { text });

/** Delete a chat room and reset consent */
export const deleteChat = (chatId) => api.delete(`/api/chats/${chatId}`);

/** Get all local flat listings */
export const getLocalListings = (params) => api.get("/api/listings", { params });

/** Search local database flat listings */
export const searchLocalListings = (searchData) => api.post("/api/listings/search", searchData);

/** Contact the owner of a flat listing */
export const contactOwner = (listingId, message) => api.post(`/api/listings/${listingId}/contact`, { message });

/** Create a new flat listing */
export const createListing = (listingData) => api.post("/api/listings", listingData);

/** Get details/status for a chat room */
export const getChatDetails = (chatId) => api.get(`/api/chats/${chatId}`);

/** Get properties listed by the logged-in owner */
export const getOwnerListings = () => api.get("/api/listings/owner");

/** Update an existing property listing */
export const updateListing = (listingId, listingData) => api.put(`/api/listings/${listingId}`, listingData);

/** Update an existing chat message (used for flat feedback JSON updates) */
export const updateChatMessage = (messageId, text) => api.put(`/api/messages/${messageId}`, { text });
