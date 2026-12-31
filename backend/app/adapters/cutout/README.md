# The background removal model

`u2netp-288.onnx` is U²-Net's small model (Qin et al., https://github.com/xuebinqin/U-2-Net,
Apache License 2.0, in `LICENSE`), in the ONNX file that rembg publishes
(https://github.com/danielgatis/rembg/releases/tag/v0.0.0, `u2netp.onnx`, SHA-256 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`).

Two things were changed, both to need less memory, which the free server is short of (D82):

- The declared input and output size is 288 pixels, not 320. It cuts clothes out as well.
- Where two layers were joined and then convolved, each is convolved with its half of the weights
  and the results are added. That is the same sum without the large joined copy: on random input
  the answers differ by at most 0.0000003.

The weights' values are the same.
