import { configureStore } from "@reduxjs/toolkit";
import {
  persistStore,
  persistReducer,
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

// Persist configuration for upload slice
const uploadPersistConfig = {
  key: "upload",
  storage,
  whitelist: ["sessions"], // Only persist upload sessions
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
