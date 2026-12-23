import { useEffect, useReducer } from "react";
import { CircuitCanvas } from "./components/canvas/CircuitCanvas";
import { FaultGamePanel } from "./components/hud/FaultGamePanel";
import { InspectorBar } from "./components/hud/InspectorBar";
import { TopBar } from "./components/layout/TopBar";
import { Workbench } from "./components/layout/Workbench";
import { MatrixPanel } from "./components/matrix/MatrixPanel";
import { createInitialState, labReducer } from "./state/labReducer";

export function App() {
  const [state, dispatch] = useReducer(labReducer, undefined, createInitialState);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          dispatch({ type: "REDO" });
        } else {
          dispatch({ type: "UNDO" });
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        dispatch({ type: "REDO" });
        return;
      }
      if (e.key === "Escape") {
        dispatch({ type: "SET_TOOL_MODE", toolMode: "select" });
        return;
      }
      if (inInput) return;

      if (e.code === "Space") {
        e.preventDefault();
        dispatch({ type: "TOGGLE_SIM_PAUSED" });
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        state.selectedPartId &&
        state.appMode === "lab"
      ) {
        e.preventDefault();
        dispatch({ type: "DELETE_PART", id: state.selectedPartId });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [state.selectedPartId, state.appMode]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0b0e14] text-[#e6edf7]">
      <TopBar state={state} dispatch={dispatch} />
      <Workbench
        canvas={<CircuitCanvas state={state} dispatch={dispatch} />}
        bottomPanel={
          state.appMode === "fault_game" ? (
            <FaultGamePanel state={state} dispatch={dispatch} />
          ) : (
            <InspectorBar state={state} dispatch={dispatch} />
          )
        }
        matrixPanel={<MatrixPanel state={state} dispatch={dispatch} />}
      />
    </div>
  );
}

export default App;
