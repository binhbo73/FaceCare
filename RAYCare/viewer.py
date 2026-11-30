"""Local PLY loading and an interactive Qt/VTK viewport."""
from pathlib import Path
import math

from PySide6.QtWidgets import QWidget, QVBoxLayout
from vtkmodules.qt.QVTKRenderWindowInteractor import QVTKRenderWindowInteractor
from vtkmodules.vtkIOPLY import vtkPLYReader
from vtkmodules.vtkRenderingCore import vtkActor, vtkPolyDataMapper, vtkRenderer
from vtkmodules.vtkInteractionStyle import vtkInteractorStyleTrackballCamera
import vtkmodules.vtkRenderingOpenGL2  # Register the OpenGL rendering backend.


def read_ply(filename):
    path = Path(filename)
    if path.suffix.lower() != ".ply":
        raise ValueError("Vui lòng chọn file định dạng .ply.")
    with path.open("rb") as stream:
        if stream.readline().strip() != b"ply":
            raise ValueError("File không có cấu trúc PLY hợp lệ.")
        counts = {}
        for _ in range(10000):
            line = stream.readline(4096).strip()
            if not line:
                raise ValueError("Header PLY bị thiếu hoặc không hợp lệ.")
            if line == b"end_header":
                break
            parts = line.split()
            if len(parts) == 3 and parts[0] == b"element":
                counts[parts[1]] = int(parts[2])
        else:
            raise ValueError("Header PLY quá dài.")
    errors = []
    reader = vtkPLYReader()
    reader.AddObserver("ErrorEvent", lambda *_: errors.append(True))
    reader.SetFileName(str(path.resolve()))
    reader.Update()
    mesh = reader.GetOutput()
    if errors or reader.GetErrorCode() or not mesh.GetNumberOfPoints():
        raise ValueError("Không thể đọc mô hình PLY. File có thể bị hỏng.")
    if (mesh.GetNumberOfPoints() != counts.get(b"vertex") or
            mesh.GetNumberOfPolys() != counts.get(b"face", 0)):
        raise ValueError("Dữ liệu PLY không đầy đủ so với header.")
    from vtkmodules.util.numpy_support import vtk_to_numpy
    import numpy as np
    if not np.isfinite(vtk_to_numpy(mesh.GetPoints().GetData())).all():
        raise ValueError("Mô hình chứa tọa độ không hợp lệ.")
    if not all(math.isfinite(value) for value in mesh.GetBounds()):
        raise ValueError("Kích thước mô hình không hợp lệ.")
    return mesh


class ModelViewport(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.models = {}
        self.mode = "rotate"
        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        self.vtk = QVTKRenderWindowInteractor(self)
        layout.addWidget(self.vtk)
        self.renderer = vtkRenderer()
        self.renderer.SetBackground(0.90, 0.94, 0.98)
        self.vtk.GetRenderWindow().AddRenderer(self.renderer)
        self.style = vtkInteractorStyleTrackballCamera()
        self.style.AddObserver("LeftButtonPressEvent", self._press)
        self.style.AddObserver("LeftButtonReleaseEvent", lambda *_: self.style.OnLeftButtonUp())
        self.vtk.SetInteractorStyle(self.style)
        self.vtk.Initialize()
        self.setMinimumHeight(350)

    def _press(self, *_):
        x, y = self.vtk.GetEventPosition()
        self.style.FindPokedRenderer(x, y)
        if self.mode == "pan":
            self.style.StartPan()
        elif self.mode == "zoom":
            self.style.StartDolly()
        else:
            self.style.OnLeftButtonDown()

    def load_model(self, slot, filename):
        # Read and validate first; a failed replacement preserves the old actor.
        mesh = read_ply(filename)
        mapper = vtkPolyDataMapper()
        mapper.SetInputData(mesh)
        colors = mesh.GetPointData().GetScalars()
        if colors and colors.GetNumberOfComponents() in (3, 4):
            mapper.SetScalarModeToUsePointData()
            mapper.SetColorModeToDirectScalars()
            mapper.ScalarVisibilityOn()
        else:
            mapper.ScalarVisibilityOff()
        actor = vtkActor()
        actor.SetMapper(mapper)
        actor.GetProperty().SetColor(0.88, 0.83, 0.73)
        actor.GetProperty().SetAmbient(0.35)
        actor.GetProperty().SetDiffuse(0.65)
        if not mesh.GetNumberOfPolys():
            actor.GetProperty().SetRepresentationToPoints()
            actor.GetProperty().SetPointSize(2)
        previous = self.models.get(slot)
        if previous:
            self.renderer.RemoveActor(previous["actor"])
        self.renderer.AddActor(actor)
        self.models[slot] = {"actor": actor, "mesh": mesh, "path": Path(filename)}
        self.show_model(slot)
        return self.models[slot]

    def show_model(self, slot=None):
        if slot is not None and slot not in self.models:
            return False
        for key, model in self.models.items():
            model["actor"].SetVisibility(slot is None or key == slot)
        self.reset_view()
        return True

    def reset_view(self):
        camera = self.renderer.GetActiveCamera()
        # RayFace exports use Y up, with the front along +Z.
        camera.SetPosition(0, 0, 1)
        camera.SetFocalPoint(0, 0, 0)
        camera.SetViewUp(0, 1, 0)
        self.renderer.ResetCamera()
        self.renderer.ResetCameraClippingRange()
        self.vtk.GetRenderWindow().Render()

    def closeEvent(self, event):
        self.vtk.Finalize()
        super().closeEvent(event)
