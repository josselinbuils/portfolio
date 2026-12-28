import { useEffect, useMemo } from 'preact/hooks';

import { kernelClient } from '../../../kernel/kernelClient';
import { showError } from '../../../store/actions';
import { getPrintedBody } from '../../../store/getPrintedBody';
import { useCADStore } from '../../../store/useCADStore';
import { getPrintDirection } from '../../../utils/printFaces';
import { createPrintView, type PrintView } from '../helpers/createPrintView';
import { type Scene3D } from '../helpers/Scene3D';

/** Shows the body to print on its bed as long as the tool is open. */
export function usePrintCheck(
  scene: Scene3D | undefined,
): PrintView | undefined {
  const isOpen = useCADStore(
    ({ printedBodyId }) => printedBodyId !== undefined,
  );
  const { history, isBusy, nozzle, printCheck } = useCADStore();
  const body = useCADStore((state) =>
    isOpen ? getPrintedBody(state) : undefined,
  );
  const direction = body && getPrintDirection(history.present, body);
  const view = useMemo(
    () => (isOpen && printCheck ? createPrintView(printCheck) : undefined),
    [isOpen, printCheck],
  );
  const isShown = view !== undefined;
  const bedKey = view && JSON.stringify([printCheck?.body.id, view.report.bed]);

  useEffect(() => {
    // The kernel may already have other bodies
    if (!isOpen || isBusy) {
      return;
    }
    let isCurrent = true;

    if (body) {
      kernelClient.checkPrint(body.id, nozzle, direction).then((report) => {
        if (isCurrent) {
          useCADStore.setState({ printCheck: report && { ...report, body } });
        }
      }, showError);
    } else {
      useCADStore.setState({ printCheck: undefined });
    }
    return () => {
      isCurrent = false;
    };
  }, [body, direction, isBusy, isOpen, nozzle]);

  useEffect(() => {
    if (scene && isShown) {
      const usualView = scene.getView();

      return () => {
        scene.setPrintView(undefined);
        scene.setView(usualView);
        useCADStore.setState({ showPrintProblem: undefined });
      };
    }
  }, [isShown, scene]);

  useEffect(() => {
    if (scene && view) {
      scene.setPrintView(view);
      useCADStore.setState({
        showPrintProblem: (problem) => scene.lookAt(view.layProblem(problem)),
      });
    }
  }, [scene, view]);

  useEffect(() => {
    if (bedKey) {
      scene?.goHome();
    }
  }, [bedKey, scene]);

  return view;
}
