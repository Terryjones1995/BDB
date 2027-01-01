#!/bin/sh
cd /home/claude/gfx
(uv venv --python 3.11 bl 2>&1 || python3.11 -m venv bl) | tail -2
(uv pip install --python bl/bin/python "bpy==4.5.9" "numpy<2" "scipy<1.14" "opencv-python-headless<4.11" pillow 2>&1 || ./bl/bin/pip install "bpy==4.5.9" "numpy<2" "scipy<1.14" "opencv-python-headless<4.11" pillow 2>&1) | tail -4
./bl/bin/python -c "import bpy,numpy,scipy,cv2;print('READY',bpy.app.version_string,numpy.__version__,cv2.__version__)"
