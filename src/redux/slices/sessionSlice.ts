import { createSelector, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { RootState } from "../store";

interface SessionSlice {
  firebaseUid: string;
  firebaseToken: string;
}

const initialState: SessionSlice = {
  firebaseUid: "",
  firebaseToken: "",
};

const sessionSlice = createSlice({
  name: "session",
  initialState,
  reducers: {
    setFirebaseUid: (state, action: PayloadAction<string>) => {
      state.firebaseUid = action.payload;
    },
    setFirebaseToken: (state, action: PayloadAction<string>) => {
      state.firebaseToken = action.payload;
    },
  },
});

export const { setFirebaseUid, setFirebaseToken } = sessionSlice.actions;

export const selectSessionSlice = (state: RootState) => state.session;

export const selectFirebaseToken = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.firebaseToken
);

export const selectFirebaseUid = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.firebaseUid
);

export default sessionSlice.reducer;
