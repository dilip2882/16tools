import { defineStrings } from '@/lib/strings';

export const s = defineStrings('engines/background-removal', {
  modelFailed: 'The background removal model could not be loaded or run.',
  offlineFirstUse: (model: string) =>
    `The ${model} model has not been downloaded yet, and this device is offline. Connect to the internet once to fetch it from Hugging Face; it is then cached here.`,
  runtimeFailed: 'Removing the background failed on this device.',
  workerFailed: 'The background removal worker could not start.',
  resultLost: 'The background removal worker stopped before returning a result.',
  badInput: 'The model input has the wrong size.',
  badMask: 'The mask size does not match its picture.',
  badSize: 'Width and height must be whole numbers greater than zero.',
  badOutput: 'The model returned an unexpected output shape.',
});
