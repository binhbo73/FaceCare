"""Smoke tests for the features implemented in the current desktop prototype."""

import os
import unittest
import tempfile
from unittest.mock import patch
from pathlib import Path

os.environ.setdefault("QT_QPA_PLATFORM", "windows" if os.name == "nt" else "offscreen")

from PySide6.QtCore import QEvent, QLibraryInfo
from PySide6.QtTest import QTest
from PySide6.QtWidgets import (
    QApplication, QLabel, QProgressBar, QPushButton, QScrollArea, QWidget,
)

from app import RAYCareWindow


class WindowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def setUp(self):
        self.window = RAYCareWindow()
        self.window.show()
        self.app.processEvents()

    def tearDown(self):
        self.window.close()
        self.window.deleteLater()
        self.app.sendPostedEvents(None, QEvent.Type.DeferredDelete)

    def test_platform_plugin_directory(self):
        expected = Path(
            QLibraryInfo.path(QLibraryInfo.LibraryPath.PluginsPath)
        ) / "platforms"
        self.assertTrue(expected.is_dir())
        self.assertEqual(Path(os.environ["QT_QPA_PLATFORM_PLUGIN_PATH"]), expected)
        if os.name == "nt":
            self.assertTrue((expected / "qwindows.dll").is_file())

    def test_initial_window_and_vietnamese_text(self):
        self.assertTrue(self.window.isVisible())
        self.assertEqual(
            self.window.windowTitle(),
            "RAYCare - Không gian làm việc 3D Bệnh nhân",
        )
        labels = [label.text() for label in self.window.findChildren(QLabel)]
        for heading in (
            "NGUỒN DỮ LIỆU", "KHUNG NHÌN 3D",
            "ĐÁNH GIÁ LÂM SÀNG", "TIẾN TRÌNH ĐIỀU TRỊ",
        ):
            self.assertIn(heading, labels)
        self.assertIn("file PLY", self.window.viewport.text())
        self.assertEqual(len(self.window.findChildren(QPushButton)), 27)

    def test_sample_treatment_progress(self):
        progress = self.window.findChildren(QProgressBar)
        self.assertEqual(len(progress), 1)
        self.assertEqual(progress[0].value(), 72)

    def test_timeline_buttons_update_viewport_and_selection(self):
        buttons = self.window.timeline_buttons
        self.assertEqual([button.text() for button in buttons], [
            "Xem T0", "Xem T1", "Xem T2", "Xem T3",
        ])
        for selected in (0, 1, 2, 3, 1, 0):
            with self.subTest(selected=selected):
                buttons[selected].click()
                self.app.processEvents()
                self.assertIn(
                    f"Giai đoạn điều trị đang chọn: T{selected}",
                    self.window.viewport.text(),
                )
                for index, button in enumerate(buttons):
                    self.assertEqual(
                        "background-color: #2673E8" in button.styleSheet(),
                        index == selected,
                    )

    def test_window_renders_at_requested_sizes(self):
        output = Path(__file__).resolve().parent / ".runtime"
        output.mkdir(exist_ok=True)
        for width, height in ((1100, 700), (1450, 900)):
            with self.subTest(width=width, height=height):
                self.window.resize(width, height)
                QTest.qWait(50)
                screenshot = self.window.grab()
                self.assertFalse(screenshot.isNull())
                self.assertTrue(screenshot.save(str(
                    output / f"smoke-{width}x{height}.png"
                )))

    def test_close_window(self):
        self.window.close()
        self.app.processEvents()
        self.assertFalse(self.window.isVisible())

    def test_small_window_content_can_scroll_without_clipped_buttons(self):
        self.window.resize(1100, 700)
        QTest.qWait(50)
        scroll = self.window.findChild(QScrollArea, "sources_scroll")
        self.assertIsNotNone(scroll)
        self.assertGreater(scroll.verticalScrollBar().maximum(), 0)
        for button in self.window.findChildren(QPushButton):
            with self.subTest(button=button.text()):
                self.assertTrue(
                    button.parentWidget().rect().contains(button.geometry()),
                    f"Clipped button: {button.text()}",
                )

    def upload(self, slot, path):
        with patch("app.QFileDialog.getOpenFileName", return_value=(str(path), "")):
            self.window.source_buttons[slot].click()
        self.app.processEvents()

    def test_real_ply_upload_render_switch_and_replace(self):
        from vtkmodules.vtkRenderingCore import vtkWindowToImageFilter
        from vtkmodules.vtkIOImage import vtkPNGWriter
        from vtkmodules.util.numpy_support import vtk_to_numpy
        import numpy as np
        root = Path(__file__).resolve().parent.parent
        viewer = self.window.model_view
        output = Path(__file__).resolve().parent / ".runtime"
        output.mkdir(exist_ok=True)
        for slot, name, points, faces in (
            ("Face Scan", "Resting.ply", 131735, 262438),
            ("IOS", "Upper.ply", 228534, 456239),
        ):
            self.upload(slot, root / name)
            model = viewer.models[slot]
            self.assertEqual(model["mesh"].GetNumberOfPoints(), points)
            self.assertEqual(model["mesh"].GetNumberOfPolys(), faces)
            self.assertEqual(model["mesh"].GetPointData().GetScalars().GetNumberOfComponents(), 3)
            self.assertTrue(model["actor"].GetMapper().GetScalarVisibility())
            self.assertIn(name, self.window.source_previews[slot].text())
            capture = vtkWindowToImageFilter()
            capture.SetInput(viewer.vtk.GetRenderWindow())
            capture.ReadFrontBufferOff()
            capture.Update()
            pixels = vtk_to_numpy(capture.GetOutput().GetPointData().GetScalars())
            self.assertGreater(np.unique(pixels, axis=0).shape[0], 100)
            writer = vtkPNGWriter()
            writer.SetFileName(str(output / (name + ".png")))
            writer.SetInputConnection(capture.GetOutputPort())
            writer.Write()
        self.assertFalse(viewer.models["Face Scan"]["actor"].GetVisibility())
        self.window.show_source("Face Scan")
        self.assertTrue(viewer.models["Face Scan"]["actor"].GetVisibility())
        self.assertFalse(viewer.models["IOS"]["actor"].GetVisibility())
        self.window.show_all_sources()
        self.assertTrue(all(m["actor"].GetVisibility() for m in viewer.models.values()))
        self.upload("IOS", root / "Upper.ply")
        self.assertEqual(viewer.renderer.GetActors().GetNumberOfItems(), 2)
        self.window.timeline_buttons[2].click()
        self.assertTrue(viewer.models["IOS"]["actor"].GetVisibility())
        self.window.resize(1450, 900)
        QTest.qWait(100)
        self.window.screen().grabWindow(int(self.window.winId())).save(str(output / "uploaded-ios.png"))

    def test_cancel_and_invalid_upload_preserve_model(self):
        from viewer import read_ply
        root = Path(__file__).resolve().parent.parent
        self.upload("Face Scan", root / "Resting.ply")
        previous = self.window.model_view.models["Face Scan"]["actor"]
        self.upload("Face Scan", "")
        with tempfile.TemporaryDirectory() as folder:
            invalid = Path(folder) / "broken.ply"
            invalid.write_text("not a PLY")
            with patch("app.QMessageBox.warning") as warning:
                self.upload("Face Scan", invalid)
                warning.assert_called_once()
            with self.assertRaises(ValueError):
                read_ply(Path(folder) / "wrong.txt")
            with self.assertRaises(OSError):
                read_ply(Path(folder) / "missing.ply")
        self.assertIs(self.window.model_view.models["Face Scan"]["actor"], previous)
        self.assertIsNone(QApplication.overrideCursor())

    def test_camera_rotate_zoom_pan_and_reset(self):
        root = Path(__file__).resolve().parent.parent
        self.upload("Face Scan", root / "Resting.ply")
        viewer = self.window.model_view
        camera = viewer.renderer.GetActiveCamera()
        initial = tuple(camera.GetPosition())
        for label, mode in (("Xoay", "rotate"), ("Thu phóng", "zoom"), ("Di chuyển", "pan")):
            next(b for b in self.window.findChildren(QPushButton) if b.text() == label).click()
            self.assertEqual(viewer.mode, mode)
            before = tuple(camera.GetPosition())
            viewer.vtk.SetEventInformation(150, 150)
            viewer.vtk.InvokeEvent("LeftButtonPressEvent")
            viewer.vtk.SetEventInformation(200, 180)
            viewer.vtk.InvokeEvent("MouseMoveEvent")
            viewer.vtk.InvokeEvent("LeftButtonReleaseEvent")
            self.assertNotEqual(before, tuple(camera.GetPosition()), mode)
        viewer.reset_view()
        for a, b in zip(initial, camera.GetPosition()):
            self.assertAlmostEqual(a, b, places=4)


class DependencyTests(unittest.TestCase):
    def test_vtk_geometry_and_pyside6_integration_import(self):
        from vtkmodules.vtkFiltersSources import vtkSphereSource
        from vtkmodules.qt.QVTKRenderWindowInteractor import (
            QVTKRenderWindowInteractor,
        )

        sphere = vtkSphereSource()
        sphere.Update()
        self.assertGreater(sphere.GetOutput().GetNumberOfPoints(), 0)
        self.assertTrue(issubclass(QVTKRenderWindowInteractor, QWidget))


if __name__ == "__main__":
    unittest.main(verbosity=2)
