import { configureStore } from "@reduxjs/toolkit";
import mapReducer from "./slices/mapSlice";
import sessionReducer from "./slices/sessionSlice";
import toolGenerationReducer from "./slices/toolGenerationSlice";

const store = configureStore({
  reducer: {
    map: mapReducer,
    session: sessionReducer,
    toolGeneration: toolGenerationReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    }),
});

export type RootState = ReturnType<typeof store.getState>;

export default store;
