import {Config} from '@remotion/cli/config';

Config.setRspack(true);
Config.setVideoImageFormat('png');
Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
Config.setCrf(19);
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
