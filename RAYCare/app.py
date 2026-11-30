import os
import sys
from pathlib import Path
from PySide6.QtCore import QLibraryInfo, Qt

os.environ["QT_QPA_PLATFORM_PLUGIN_PATH"] = os.path.join(
    QLibraryInfo.path(QLibraryInfo.LibraryPath.PluginsPath), "platforms"
)

from PySide6.QtWidgets import (
    QApplication,
    QMainWindow,
    QWidget,
    QFrame,
    QLabel,
    QPushButton,
    QHBoxLayout,
    QVBoxLayout,
    QLayout,
    QScrollArea,
    QSizePolicy,
    QProgressBar,
    QFileDialog,
    QMessageBox,
)
from viewer import ModelViewport


# ==========================================
# 1. HÀM TẠO NHÃN
# ==========================================

def make_label(text, size=12, bold=False, color="#243B60"):
    label = QLabel(text)
    label.setStyleSheet(f"""
        color: {color};
        font-size: {size}px;
        font-weight: {"bold" if bold else "normal"};
    """)
    return label


# ==========================================
# 2. HÀM TẠO NÚT
# ==========================================

def make_button(text, primary=False):
    button = QPushButton(text)
    button.setCursor(Qt.CursorShape.PointingHandCursor)

    if primary:
        button.setStyleSheet("""
            QPushButton {
                background-color: #2673E8;
                color: white;
                border: none;
                border-radius: 9px;
                padding: 9px 15px;
                font-weight: bold;
            }
            QPushButton:hover {
                background-color: #155BC4;
            }
        """)
    else:
        button.setStyleSheet("""
            QPushButton {
                background-color: white;
                color: #36547E;
                border: 1px solid #DCE6F5;
                border-radius: 8px;
                padding: 8px 12px;
            }
            QPushButton:hover {
                background-color: #EDF4FF;
            }
        """)

    return button


# ==========================================
# 3. TẠO CARD
# ==========================================

def make_card(title, subtitle=""):
    card = QFrame()
    card.setObjectName("card")

    layout = QVBoxLayout(card)
    layout.setContentsMargins(12, 10, 12, 10)
    layout.setSpacing(7)

    layout.addWidget(make_label(title, 12, True))

    if subtitle:
        layout.addWidget(
            make_label(subtitle, 10, False, "#7184A3")
        )

    return card, layout


def make_scrollable(panel, name):
    panel.layout().setSizeConstraint(QLayout.SizeConstraint.SetMinimumSize)
    scroll = QScrollArea()
    scroll.setObjectName(name)
    scroll.setWidgetResizable(True)
    scroll.setFrameShape(QFrame.Shape.NoFrame)
    scroll.setMinimumWidth(
        panel.minimumSizeHint().width() + scroll.verticalScrollBar().sizeHint().width()
    )
    scroll.setWidget(panel)
    return scroll


# ==========================================
# 4. CỬA SỔ CHÍNH
# ==========================================

class RAYCareWindow(QMainWindow):

    def __init__(self):
        super().__init__()

        self.setWindowTitle("RAYCare - Không gian làm việc 3D Bệnh nhân")
        self.resize(1450, 900)
        self.setMinimumSize(1100, 700)
        self.source_previews = {}
        self.source_buttons = {}

        self.setup_ui()
        self.apply_style()

    # ======================================
    # XÂY DỰNG GIAO DIỆN
    # ======================================

    def setup_ui(self):

        central = QWidget()
        self.setCentralWidget(central)

        main_layout = QVBoxLayout(central)
        main_layout.setContentsMargins(12, 10, 12, 10)
        main_layout.setSpacing(10)

        # HEADER
        header = self.create_header()
        main_layout.addWidget(header)

        # KHU VỰC NỘI DUNG CHÍNH
        content = QHBoxLayout()
        content.setSpacing(10)

        left_panel = make_scrollable(self.create_data_sources(), "sources_scroll")
        center_panel = self.create_viewport()
        right_panel = make_scrollable(self.create_assessment(), "assessment_scroll")

        content.addWidget(left_panel, 22)
        content.addWidget(center_panel, 53)
        content.addWidget(right_panel, 25)

        main_layout.addLayout(content, 7)

        # TREATMENT TIMELINE
        timeline = self.create_timeline()
        main_layout.addWidget(timeline, 3)

    # ======================================
    # HEADER
    # ======================================

    def create_header(self):

        header = QFrame()
        header.setObjectName("header")

        layout = QHBoxLayout(header)
        layout.setContentsMargins(15, 10, 15, 10)

        logo = make_label("✚ RAYCare", 19, True, "#245EAD")
        layout.addWidget(logo)

        layout.addSpacing(25)

        patient = make_label(
            "BỆNH NHÂN: Nguyễn Thị Minh Anh  |  MÃ BN: RC2025001234",
            12, True
        )
        layout.addWidget(patient)

        layout.addStretch()

        for name in ["Tiến trình 3D", "Phân tích", "Báo cáo",
                     "Cổng bệnh nhân"]:
            layout.addWidget(make_button(name, name == "Tiến trình 3D"))

        return header

    # ======================================
    # DATA SOURCES
    # ======================================

    def create_data_sources(self):

        panel, layout = make_card("NGUỒN DỮ LIỆU")

        sources = [
            ("Face Scan", "Quét khuôn mặt 3D"),
            ("IOS", "Quét trong miệng 3D"),
            ("X-Quang", "Chụp phim toàn cảnh"),
            ("MRI", "Chụp cộng hưởng từ"),
        ]

        for name, description in sources:

            card, card_layout = make_card(name, description)

            preview = QLabel("Xem trước Ảnh / 3D")
            preview.setAlignment(Qt.AlignmentFlag.AlignCenter)
            preview.setMinimumHeight(65)
            preview.setStyleSheet("""
                background: #EAF1FC;
                color: #6682AA;
                border-radius: 8px;
                padding: 8px;
            """)

            card_layout.addWidget(preview)
            button = make_button("Mở " + name)
            self.source_previews[name] = preview
            self.source_buttons[name] = button
            if name in ("Face Scan", "IOS"):
                button.clicked.connect(lambda checked=False, source=name: self.open_ply(source))
            card_layout.addWidget(button)

            layout.addWidget(card)

        layout.addStretch()

        return panel

    # ======================================
    # 3D VIEWPORT
    # ======================================

    def create_viewport(self):

        panel, layout = make_card(
            "KHUNG NHÌN 3D",
            "Trực quan hóa dữ liệu khuôn mặt bệnh nhân"
        )

        toolbar = QHBoxLayout()

        for name in ["Chồng ghép 3D", "Chia đôi màn hình", "Chuỗi thời gian"]:
            toolbar.addWidget(make_button(name))

        layout.addLayout(toolbar)

        model_tabs = QHBoxLayout()
        for source in ("Face Scan", "IOS"):
            button = make_button("Xem " + source)
            button.clicked.connect(lambda checked=False, s=source: self.show_source(s))
            model_tabs.addWidget(button)
        layout.addLayout(model_tabs)

        self.viewport = QLabel(
            "KHUNG NHÌN BỆNH NHÂN 3D\n\n"
            "Mô hình khuôn mặt 3D sẽ hiển thị tại đây\n\n"
            "Tích hợp 3D - Bước phát triển tiếp theo"
        )

        self.viewport.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.viewport.setMinimumHeight(350)
        self.viewport.setSizePolicy(
            QSizePolicy.Policy.Expanding,
            QSizePolicy.Policy.Expanding
        )

        self.viewport.setStyleSheet("""
            background-color: #E6EFFB;
            border-radius: 12px;
            color: #42648F;
            font-size: 16px;
            font-weight: bold;
        """)

        self.viewport.setMinimumHeight(0)
        self.viewport.setWordWrap(True)
        self.viewport.setStyleSheet("color: #42648F; font-size: 11px;")
        self.viewport.setText("Chọn Mở Face Scan hoặc Mở IOS để tải file PLY từ máy.")
        layout.addWidget(self.viewport)
        self.model_view = ModelViewport()
        layout.addWidget(self.model_view, 1)
        hint = make_label("Kéo chuột: xoay · Con lăn: thu phóng · Shift + kéo: di chuyển", 10)
        layout.addWidget(hint)

        toolbar.itemAt(0).widget().setToolTip("Hiện hai mô hình theo tọa độ gốc; chưa tự căn chỉnh.")
        toolbar.itemAt(0).widget().clicked.connect(self.show_all_sources)

        controls = QHBoxLayout()

        for name in ["Xoay", "Thu phóng", "Di chuyển", "Đặt lại góc nhìn"]:
            button = make_button(name)
            if name == "Đặt lại góc nhìn":
                button.clicked.connect(self.model_view.reset_view)
            else:
                mode = {"Xoay": "rotate", "Thu phóng": "zoom", "Di chuyển": "pan"}[name]
                button.clicked.connect(lambda checked=False, m=mode: setattr(self.model_view, "mode", m))
            controls.addWidget(button)

        layout.addLayout(controls)

        return panel

    def open_ply(self, source):
        current = self.model_view.models.get(source)
        directory = str(current["path"].parent if current else Path(__file__).resolve().parent.parent)
        filename, _ = QFileDialog.getOpenFileName(
            self, "Mở " + source + " — chọn file PLY", directory, "Mô hình PLY (*.ply *.PLY)"
        )
        if not filename:
            return
        self.load_ply(source, filename)

    def load_ply(self, source, filename):
        QApplication.setOverrideCursor(Qt.CursorShape.WaitCursor)
        try:
            model = self.model_view.load_model(source, filename)
        except (OSError, ValueError) as error:
            QApplication.restoreOverrideCursor()
            QMessageBox.warning(self, "Không thể mở file PLY", str(error))
            return False
        finally:
            if QApplication.overrideCursor() is not None:
                QApplication.restoreOverrideCursor()
        mesh = model["mesh"]
        self.source_previews[source].setText(
            f"Đã tải: {Path(filename).name}\n{mesh.GetNumberOfPoints():,} đỉnh · {mesh.GetNumberOfPolys():,} mặt"
        )
        self.source_previews[source].setWordWrap(True)
        self.show_source(source)
        return True

    def show_source(self, source):
        if self.model_view.show_model(source):
            self.viewport.setText(f"{source} — {self.model_view.models[source]['path'].name}")
        else:
            self.viewport.setText(f"Chưa có {source}. Chọn nút Mở {source} để tải file PLY.")

    def show_all_sources(self):
        if self.model_view.models:
            self.model_view.show_model()
            self.viewport.setText("Hai nguồn theo tọa độ gốc — chưa tự căn chỉnh vị trí.")

    def closeEvent(self, event):
        self.model_view.close()
        super().closeEvent(event)

    # ======================================
    # CLINICAL ASSESSMENT
    # ======================================

    def create_assessment(self):

        panel, layout = make_card("ĐÁNH GIÁ LÂM SÀNG")

        tabs = QHBoxLayout()

        for name in ["Tổng quan", "Đo đạc", "Kế hoạch điều trị"]:
            tabs.addWidget(make_button(name))

        layout.addLayout(tabs)

        progress_card, progress_layout = make_card(
            "Tiến độ điều trị",
            "Tiến triển tốt"
        )

        progress = QProgressBar()
        progress.setValue(72)
        progress.setTextVisible(True)

        progress_layout.addWidget(progress)
        layout.addWidget(progress_card)

        findings, findings_layout = make_card("GHI NHẬN CHÍNH")

        findings_layout.addWidget(
            make_label("✓ Thể tích tổn thương giảm 42%", 10)
        )
        findings_layout.addWidget(
            make_label("✓ Không phát hiện bất thường mới", 10)
        )
        findings_layout.addWidget(
            make_label("✓ Tình trạng mô mềm ổn định", 10)
        )

        layout.addWidget(findings)

        events, events_layout = make_card(
            "CÁC MỐC ĐIỀU TRỊ"
        )

        event_list = [
            "T0 - Khám ban đầu",
            "T1 - Chẩn đoán / Kế hoạch",
            "T2 - Điều trị",
            "T3 - Tái khám",
        ]

        for event in event_list:
            events_layout.addWidget(
                make_label("●  " + event, 11)
            )

        layout.addWidget(events)

        treatment, treatment_layout = make_card(
            "ĐIỀU TRỊ CHÍNH"
        )

        treatment_layout.addWidget(
            make_label("Phẫu thuật chỉnh hình xương hàm", 11, True)
        )
        treatment_layout.addWidget(
            make_label("Đẩy xương hàm trên ra trước", 10)
        )

        layout.addWidget(treatment)
        layout.addStretch()

        return panel

    # ======================================
    # TREATMENT TIMELINE
    # ======================================

    def create_timeline(self):

        panel, layout = make_card("TIẾN TRÌNH ĐIỀU TRỊ")

        timeline = QHBoxLayout()
        timeline.setSpacing(10)

        events = [
            ("T0", "Khám ban đầu", "12/03/2025"),
            ("T1", "Chẩn đoán / Kế hoạch", "15/03/2025"),
            ("T2", "Điều trị", "20/03/2025"),
            ("T3", "Tái khám", "24/09/2025"),
        ]

        self.timeline_buttons = []

        for code, title, date in events:

            card, card_layout = make_card(
                code + " - " + title,
                date
            )

            select_button = make_button(
                "Xem " + code,
                code == "T0"
            )

            select_button.clicked.connect(
                lambda checked=False, t=code:
                self.select_timeline(t)
            )

            card_layout.addWidget(select_button)

            timeline.addWidget(card, 1)
            self.timeline_buttons.append(select_button)

        layout.addLayout(timeline)

        actions = QHBoxLayout()

        actions.addStretch()
        actions.addWidget(make_button("So sánh"))
        actions.addWidget(make_button("Tạo báo cáo"))
        actions.addWidget(make_button("Xuất dữ liệu"))

        layout.addLayout(actions)

        return panel

    # ======================================
    # CHỌN MỐC THỜI GIAN
    # ======================================

    def select_timeline(self, selected):

        for code, button in zip(
            ["T0", "T1", "T2", "T3"],
            self.timeline_buttons
        ):
            button.setStyleSheet(
                make_button(
                    "Xem " + code,
                    code == selected
                ).styleSheet()
            )

        if self.model_view.models:
            self.statusBar().showMessage(f"Mốc đang chọn: {selected}. Mô hình hiện tại chưa được gán theo mốc.")
            return
        self.viewport.setText(
            f"KHUNG NHÌN BỆNH NHÂN 3D\n\n"
            f"Giai đoạn điều trị đang chọn: {selected}\n\n"
            "Tính năng đồng bộ dữ liệu 3D sẽ được bổ sung sau."
        )

    # ======================================
    # THIẾT KẾ MÀU SẮC
    # ======================================

    def apply_style(self):

        self.setStyleSheet("""
            QMainWindow {
                background-color: #F2F6FC;
            }

            QFrame#header {
                background-color: white;
                border: 1px solid #DCE6F5;
                border-radius: 12px;
            }

            QFrame#card {
                background-color: white;
                border: 1px solid #DCE6F5;
                border-radius: 10px;
            }

            QProgressBar {
                border: none;
                border-radius: 6px;
                background: #E8EEF8;
                height: 12px;
                text-align: center;
                color: #244A7A;
            }

            QProgressBar::chunk {
                background-color: #31C48D;
                border-radius: 6px;
            }
        """)


# ==========================================
# 5. KHỞI ĐỘNG RAYCARE
# ==========================================

if __name__ == "__main__":

    app = QApplication(sys.argv)

    window = RAYCareWindow()
    window.show()

    sys.exit(app.exec())
