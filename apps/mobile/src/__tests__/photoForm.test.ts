// Expo's own fetch, which the phone uses; Jest's network is a stand-in and takes anything.
import { convertFormDataAsync } from "expo/src/winter/fetch/convertFormData";

import { photoForm } from "../api/photos";

test("the phone's fetch can send the photo: its bytes, as a JPEG file", async () => {
  const append = jest.spyOn(FormData.prototype, "append");
  photoForm("file:///prepared.jpg");
  const [name, part] = append.mock.calls[0] as unknown as [string, unknown];
  append.mockRestore();

  const { body } = await convertFormDataAsync({
    entries: () => [[name, part]],
  } as unknown as FormData);

  const sent = new TextDecoder().decode(body);
  expect(sent).toContain('name="file"; filename="prepared.jpg"');
  expect(sent).toContain("content-type: image/jpeg");
  expect(sent).toContain("bytes of file:///prepared.jpg");
});
