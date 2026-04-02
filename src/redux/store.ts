import { configureStore } from "@reduxjs/toolkit";
import mapReducer from "./slices/mapSlice";
import sessionReducer from "./slices/sessionSlice";
import toolGenerationReducer from "./slices/toolGenerationSlice";
import uploadReducer from "./slices/uploadSlice";
import catalogUiReducer from "./slices/catalogUiSlice";

const store = configureStore({
  reducer: {
    map: mapReducer,
    session: sessionReducer,
    toolGeneration: toolGenerationReducer,
    upload: uploadReducer,
    catalogUi: catalogUiReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export default store;
