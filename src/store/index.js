import { combineReducers, legacy_createStore as createStore } from "redux";

const initialDbState = {
  siona: { status: "uninitialized", dbName: null },
  swati: { status: "uninitialized", dbName: null },
  sudhi: { status: "uninitialized", dbName: null },
  vilaano: { status: "uninitialized", dbName: null },
};

function databasesReducer(state = initialDbState, action) {
  switch (action.type) {
    case "db/setStatus":
      return {
        ...state,
        [action.payload.key]: {
          status: action.payload.status,
          dbName: action.payload.dbName || null,
          updatedAt: new Date().toISOString(),
        },
      };
    default:
      return state;
  }
}

const initialSyncState = {
  recentEvents: [],
  totalSyncedOrders: 0,
  totalStepUpdates: 0,
};

function syncReducer(state = initialSyncState, action) {
  switch (action.type) {
    case "sync/recordOrder":
      return {
        ...state,
        totalSyncedOrders: state.totalSyncedOrders + 1,
        recentEvents: [
          { ...action.payload, kind: "ORDER_SYNC", at: new Date().toISOString() },
          ...state.recentEvents,
        ].slice(0, 50),
      };
    case "sync/recordStep":
      return {
        ...state,
        totalStepUpdates: state.totalStepUpdates + 1,
        recentEvents: [
          { ...action.payload, kind: "STEP_SYNC", at: new Date().toISOString() },
          ...state.recentEvents,
        ].slice(0, 50),
      };
    default:
      return state;
  }
}

const rootReducer = combineReducers({
  databases: databasesReducer,
  sync: syncReducer,
});

export const store = createStore(rootReducer);
