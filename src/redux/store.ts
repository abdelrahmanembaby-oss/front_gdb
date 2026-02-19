import { configureStore } from "@reduxjs/toolkit";
import {
  persistStore,
  persistReducer,
  createTransform,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from "redux-persist";
import storage from "redux-persist/lib/storage"; // defaults to localStorage
import mapReducer from "./slices/mapSlice";
import sessionReducer from "./slices/sessionSlice";
import toolGenerationReducer from "./slices/toolGenerationSlice";
import uploadReducer from "./slices/uploadSlice";

// Transform to filter out terminal states from persistence
// Only persist active uploads (uploading/processing) to enable resume
// Keep partial_success for retry capability
// Terminal states are cleared automatically to prevent duplicate toasts on refresh
const filterTerminalStates = createTransform(
  // State being saved TO localStorage (outbound)
  (state: any) => {
    if (!state?.sessions) return state;

    return {
      ...state,
      sessions: Object.fromEntries(
        Object.entries(state.sessions).filter(([_, session]: [string, any]) =>
          // Keep: uploading, processing, partial_success (for retry)
          // Filter: done, failed, canceled
          !["done", "failed", "canceled"].includes(session.phase)
        )
      )
    };
  },
  // State being loaded FROM localStorage (inbound) - strip terminal states defensively
  // Handles race conditions where done/failed/canceled leaked into localStorage before the
  // outbound transform could run (e.g., rapid refresh after upload completion)
  (state: any) => {
    if (!state?.sessions) return state;
    return {
      ...state,
      sessions: Object.fromEntries(
        Object.entries(state.sessions).filter(([_, session]: [string, any]) =>
          !["done", "failed", "canceled"].includes(session.phase)
        )
      )
    };
  },
  { whitelist: ['upload'] }
);

// Persist configuration for upload slice
const uploadPersistConfig = {
  key: "upload",
  storage,
  whitelist: ["sessions"], // Only persist upload sessions
  transforms: [filterTerminalStates], // Filter out terminal states
};

const persistedUploadReducer = persistReducer(uploadPersistConfig, uploadReducer);

const store = configureStore({
  reducer: {
    map: mapReducer,
    session: sessionReducer,
    toolGeneration: toolGenerationReducer,
    upload: persistedUploadReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore redux-persist actions
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export const persistor = persistStore(store);
export type RootState = ReturnType<typeof store.getState>;

export default store;
