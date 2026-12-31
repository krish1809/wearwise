"""Finding the piece in a photo, so its background can be removed.

- ModelCutout: a small open model (U²-Net's, see README.md) that runs inside the API. No photo
  leaves WearWise for this, and it costs nothing. It needs about 120 MB while it works, so its
  caller sends one photo at a time (photos.one_at_a_time).
- FakeCutout: for tests.
"""

from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, Protocol

from PIL import Image

if TYPE_CHECKING:
    import onnxruntime

MODEL = Path(__file__).with_name("u2netp-288.onnx")
SIDE = 288


class CutoutFailed(Exception):
    """The model couldn't be loaded or run."""


class Cutout(Protocol):
    def mask(self, image: Image.Image) -> Image.Image:
        """Which pixels belong to the piece, as a greyscale image of the same size: white is
        the piece, black is the background. `image` is RGB."""
        ...


class ModelCutout:
    def __init__(self) -> None:
        self._session: onnxruntime.InferenceSession | None = None

    def mask(self, image: Image.Image) -> Image.Image:
        try:
            return self._run(image)
        except Exception as error:
            raise CutoutFailed(str(error)) from error

    def _run(self, image: Image.Image) -> Image.Image:
        # Imported on first use: about 65 MB that a server which removes no background never needs.
        import numpy as np

        session = self._loaded()
        small = image.resize((SIDE, SIDE), Image.Resampling.LANCZOS)
        pixels = np.asarray(small, dtype=np.float32)
        # The brightness and spread of the photos the model was trained on.
        mean = np.array([0.485, 0.456, 0.406], np.float32)
        spread = np.array([0.229, 0.224, 0.225], np.float32)
        scaled = (pixels / max(float(pixels.max()), 1.0) - mean) / spread
        batch = scaled.transpose(2, 0, 1)[np.newaxis].astype(np.float32)
        # The first output is the model's final answer; the others are its drafts.
        name = session.get_outputs()[0].name
        found = np.asarray(session.run([name], {session.get_inputs()[0].name: batch})[0])[0, 0]
        mask = Image.fromarray((found.clip(0, 1) * 255).astype(np.uint8))
        return mask.resize(image.size, Image.Resampling.BICUBIC)

    def _loaded(self) -> onnxruntime.InferenceSession:
        if self._session is None:
            import onnxruntime

            options = onnxruntime.SessionOptions()
            options.intra_op_num_threads = 1
            options.inter_op_num_threads = 1
            # Without these the runtime keeps about 400 MB for next time.
            options.enable_cpu_mem_arena = False
            options.enable_mem_pattern = False
            # The highest level trades memory for speed.
            options.graph_optimization_level = (
                onnxruntime.GraphOptimizationLevel.ORT_ENABLE_EXTENDED
            )
            self._session = onnxruntime.InferenceSession(
                MODEL, options, providers=["CPUExecutionProvider"]
            )
        return self._session


class FakeCutout:
    """For tests: the piece is the middle half of the photo, or whatever `piece` says, as
    shares of the width and height."""

    def __init__(self) -> None:
        self.piece: tuple[float, float, float, float] | None = (0.25, 0.25, 0.75, 0.75)
        self.error: Exception | None = None
        self.calls = 0

    def mask(self, image: Image.Image) -> Image.Image:
        self.calls += 1
        if self.error:
            raise self.error
        mask = Image.new("L", image.size, 0)
        if self.piece:
            left, top, right, bottom = self.piece
            width, height = image.size
            mask.paste(
                255,
                (
                    round(left * width),
                    round(top * height),
                    round(right * width),
                    round(bottom * height),
                ),
            )
        return mask


@lru_cache
def get_cutout() -> Cutout:
    return ModelCutout()
