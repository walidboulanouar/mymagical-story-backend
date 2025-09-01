# Upload



Using Cloudinary's upload capabilities, you can upload media assets in bulk with a variety of options for customizing how they will be uploaded.

When you upload to Cloudinary, your asset isn't only stored, but Cloudinary also automatically analyzes and saves important data about each asset, such as format, size, resolution, prominent colors, etc. This data is also automatically indexed to enable searching on those attributes.  

Cloudinary provides a secure and comprehensive API for easily uploading media files from server-side code, directly from the browser or from a mobile application. For full details, see the [Upload API reference](image_upload_api_reference). When needed, you can also use the API to perform unsigned uploads, but with a limited set of available upload parameters as a security precaution.

> **TIP**: :title=New to Cloudinary?

This guide provides an in-depth overview of Cloudinary's Upload API capabilities. To get started with the basics of uploading (and more) in 5 minutes or less, we recommend you first run through one of our [backend SDK quick starts](sdk_quickstarts). 

Each quick start gives you the code to configure your SDK, run your first upload, and then perform a few other common Cloudinary operations, all using your favorite programming language or framework. 

If you haven't moved over your existing assets to Cloudinary yet, you may also want to check out our [Migration guide](migration).

## Upload with Cloudinary MCP in Cursor

The **Asset Management MCP server** enables AI agents to upload images, videos, and raw files to your product environment and generate code that integrates Cloudinary functionality into your applications.

**Learn more**: [Cloudinary MCP servers and LLM tools](cloudinary_llm_mcp)

## Quick examples

**Example 1**: Upload the local `hat.jpg` image, and use the filename to set the [public ID](upload_parameters#public_id).

```multi
|ruby 
Cloudinary::Uploader.upload("hat.jpg", 
  use_filename: true)

|php_2
use Cloudinary\Api\Upload\UploadApi;

(new UploadApi())->upload('hat.jpg', [
  'use_filename' => true]);
    
  
|python
cloudinary.uploader.upload("hat.jpg", 
  use_filename = True)

|nodejs
cloudinary.v2.uploader
.upload("hat.jpg", { 
  use_filename: true})
.then(result=>console.log(result));
  
|java
Map params = ObjectUtils.asMap(
    "use_filename", true);
Map uploadResult = cloudinary.uploader().upload(new File("hat.jpg"), params);

|csharp
var uploadParams = new ImageUploadParams()
    {
        File = new FileDescription(@"hat.jpg"),   
        UseFilename = true};
var uploadResult = cloudinary.Upload(uploadParams);

|go
resp, err := cld.Upload.Upload(ctx, "hat.jpg", uploader.UploadParams{
  UseFilename: api.Bool(true)
})

|android
MediaManager.get().upload("hat.jpg")
   .option("use_filename", "true")
   .dispatch();

let params = CLDUploadRequestParams()
  .setUseFilename(true)
var mySig = MyFunction(params)  // your own function that returns a signature generated on your backend
params.setSignature(CLDSignature(signature: mySig.signature, timestamp: mySig.timestamp))
let request = cloudinary.createUploader().signedUpload(
    url: URL(string:"hat.jpg")!, params: params)

|curl
curl https://api.cloudinary.com/v1_1/demo/image/upload -X POST --data 'file=https://www.example.com/hat.jpg&use_filename=true&timestamp=173719931&api_key=436464676&signature=a788d68f86a6f868af'
```

**Example 2**: 

* Upload a remote image from wikipedia
* Set the [public ID](upload_parameters#public_id) as "wiki_shirt"
* Request [color and quality analysis](semantic_data_extraction)
* Run the [Google Auto Tagging](google_auto_tagging_addon#adding_resource_tags_to_images) add-on 
* Automatically add the detected categories as tags to the asset

```multi
|ruby 
Cloudinary::Uploader.upload("https://upload.wikimedia.org/wikipedia/commons/0/01/Charvet_shirt.jpg", 
  public_id: "wiki_shirt", 
  quality_analysis: true,
  colors: true,
  categorization: "google_tagging",
  auto_tagging: 0.8)

|php_2
use Cloudinary\Api\Upload\UploadApi;

(new UploadApi())->upload('https://upload.wikimedia.org/wikipedia/commons/0/01/Charvet_shirt.jpg', [
  'public_id' => 'wiki_shirt', 
  'quality_analysis' => true,  
  'colors' => true, 
  'categorization' => 'google_tagging', 
  'auto_tagging' => 0.8]);
    
  
|python
cloudinary.uploader.upload("https://upload.wikimedia.org/wikipedia/commons/0/01/Charvet_shirt.jpg", 
  public_id = "wiki_shirt",
  quality_analysis = True, 
  colors = True,  
  categorization = "google_tagging",
  auto_tagging = 0.8)

|nodejs
cloudinary.v2.uploader
.upload("https://upload.wikimedia.org/wikipedia/commons/0/01/Charvet_shirt.jpg", { 
  public_id: "wiki_shirt",
  quality_analysis: true, 
  colors: true, 
  categorization: "google_tagging",
  auto_tagging: 0.8})
.then(result=>console.log(result));
  
|java
Map params = ObjectUtils.asMap(
    "public_id", "wiki_shirt", 
    "quality_analysis", true,
    "colors", true,
    "categorization", "google_tagging", 
    "auto_tagging", 0.8);
Map uploadResult = cloudinary.uploader().upload(new File("https://upload.wikimedia.org/wikipedia/commons/0/01/charvet_shirt.jpg"), params);

|csharp
var uploadParams = new ImageUploadParams()
    {
        File = new FileDescription(@"https://upload.wikimedia.org/wikipedia/commons/0/01/charvet_shirt.jpg"),        
        PublicId = "wiki_shirt",
        QualityAnalysis = true,
        Colors = true,        
        Categorization = "google_tagging",
        AutoTagging = 0.8};
var uploadResult = cloudinary.Upload(uploadParams);

|go
resp, err := cld.Upload.Upload(ctx,"https://upload.wikimedia.org/wikipedia/commons/0/01/charvet_shirt.jpg",uploader.UploadParams{
  PublicID:  "wiki_shirt",
        QualityAnalysis: api.Bool(true),
        Colors: api.Bool(true),        
        Categorization: "google_tagging",
        AutoTagging: 0.8
});

|android
MediaManager.get().upload("https://upload.wikimedia.org/wikipedia/commons/0/01/charvet_shirt.jpg")
   .option("public_id", "wiki_shirt")
   .option("quality_analysis", "true")
   .option("colors", "true")
   .option("categorization", "google_tagging")
   .option("auto_tagging", "0.8")
   .dispatch();

|swift
let params = CLDUploadRequestParams()
  .setPublicId("wiki_shirt")
  .setQualityAnalysis(true)
  .setColors(true)
  .setCategorization(google_tagging)
  .setAutoTagging(0.8)
var mySig = MyFunction(params)  // your own function that returns a signature generated on your backend
params.setSignature(CLDSignature(signature: mySig.signature, timestamp: mySig.timestamp))
let request = cloudinary.createUploader().signedUpload(
    url: URL(string:"https://upload.wikimedia.org/wikipedia/commons/0/01/charvet_shirt.jpg")!, params: params)




|curl
curl https://api.cloudinary.com/v1_1/demo/image/upload -X POST --data 'file=https://www.example.com/https://upload.wikimedia.org/wikipedia/commons/0/01/charvet_shirt.jpg&public_id="wiki_shirt"&quality_analysis=true&colors=true&categorization="google_tagging"&auto_tagging=true&timestamp=173719931&api_key=436464676&signature=a788d68f86a6f868af'
```

### Programmatic upload with the Node.js SDK video tutorial

Watch this video on how to quickly upload images, videos and other media files to Cloudinary using Cloudinary's Node.js SDK.

  This video is brought to you by Cloudinary's video player - embed your own!

#### Tutorial contents This tutorial presents the following topics. Click a timestamp to jump to that part of the video.
#### Supported programming languages
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=0 :sec=11 :player=cld} | Our tutorial uses [Node.js](node_integration) and server-side scripts to demonstrate the upload capabilities. However, we [support many popular programming languages](cloudinary_sdks), including [Ruby](rails_integration), [PHP](php_integration), [Python](dotnet_integration) and more. 
|

#### Write your script
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=0 :sec=32 :player=cld} | Start writing a script that uses Cloudinary's Upload API to get the image into your Cloudinary product environment. Our example requires two different libraries - the [Cloudinary Node.js SDK](node_integration#installation) and [dotenv](https://www.npmjs.com/package/dotenv), which allows your development environment to [use your Cloudinary credentials](node_integration#configuration) and upload the assets in an authenticated way.
|

#### Retrieve your environment variable
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=0 :sec=50 :player=cld} | Retrieve your environment variable from the [API Keys](product_environment_settings#api_keys) page of the Cloudinary Console Settings, then paste it into a **.env** file in your development project. Do not expose your Cloudinary product environment credentials in your site's frontend and public code.
|

> **NOTE**:
>
> You can no longer access your full credentials directly from the Dashboard. Find your **Cloud name** on the [Dashboard](https://console.cloudinary.com/pm/developer-dashboard), and all credentials, including **API Key**, **API Secret**, and **API environment variable**, on the [API Keys](https://console.cloudinary.com/settings/api-keys) page of the Cloudinary Console Settings.

#### Call the Upload API
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=1 :sec=14 :player=cld} | Call the [Cloudinary Upload API](image_upload_api_reference), then [reference the file you want to upload](node_image_and_video_upload#server_side_upload). 
|

#### Add callback functions
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=1 :sec=19 :player=cld} | Add your [callback functions](https://nodejs.org/en/learn/asynchronous-work/javascript-asynchronous-programming-and-callbacks#callbacks/). This tutorial [uses promises to handle the successes and failures in the code](https://tpiros.dev/blog/promises-in-javascript/).
|

### Ensure script libraries are installed
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=1 :sec=26 :player=cld} | Make sure all of our script's libraries [are properly installed](https://docs.npmjs.com/cli/v7/commands/npm-install) with a simple `npm i` command. If you opening your **package.json** file, you can see all of the packages have been listed as dependencies.
|

#### Run the script and upload the local asset
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=1 :sec=41 :player=cld} | You should have gotten [a successful JSON response](upload_images#upload_response) with lots of data about the uploaded file, including its resolution, file size, format, and more. The file is also now an immediately deliverable asset from a secure, HTTPS URL.
|

#### Upload an asset from a public URL
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=2 :sec=00 :player=cld} | To upload a file from any public URL, [simply enter the full URL of the asset](upload_parameters#upload_from_a_remote_url), instead of the local file path.
|

#### Add parameters to the upload call
{table:class=tutorial-bullets}|  | 
| --- | --- |
|{videotime:id=media :min=2 :sec=19 :player=cld} | You can [edit the file's public ID](upload_parameters#public_id), so the asset is named exactly what you want it to be. It is also possible to [add tags to the asset](image_upload_api_reference#tags_method), so you can easily find and deliver it later. You can even [apply quality analysis features](image_quality_analysis) to provide automation, based on the blurriness or overall size of the asset.

## Basic uploading 

You can upload assets programmatically either by using authenticated uploads that include a signature, or using unauthenticated uploads without a signature but with certain restrictions for security reasons. 

The `upload` API method enables you to upload files with a direct call to Cloudinary by sending an HTTPS POST request to the following Cloudinary REST API URL:

`https://api.cloudinary.com/v1_1/<cloud name>/<resource_type>/upload`

**Where:**

   * `cloud name` is the name of your Cloudinary product environment.
   * `resource_type` is the type of file to upload. Valid values: `image`, `raw`, `video` and `auto` to automatically detect the file type.

For example, to upload an image file to the Cloudinary 'demo' product environment, send an HTTPS POST request to the following URL:

`https://api.cloudinary.com/v1_1/demo/image/upload`

The contents of the POST request you send to Cloudinary depends on whether or not you are making an [authenticated request](#authenticated_requests) or an [unauthenticated request](#unauthenticated_requests).

Uploading is performed synchronously, and once finished, the uploaded asset is immediately available for transformation and delivery. 

> **TIP**:
>
> :title=Tips

> * Use the [auto-upload](migration#lazy_migration_with_auto_upload) feature for lazy migration of all your assets from a remote location to Cloudinary with minimal effort on your side.

> * [Enterprise](https://cloudinary.com/pricing#pricing-enterprise) customers can set up their account to use an [EU or AP data center](image_upload_api_reference#alternative_data_centers_and_endpoints_premium_feature) with the endpoints becoming `api-eu.cloudinary.com` or `api-ap.cloudinary.com` respectively.

### Authenticated requests

Authenticated upload requests are performed over HTTPS using a secure protocol and include an authentication signature that is generated based on your product environment's `cloud_name`, `api_key` and `api_secret` parameters. This signature should be generated on your backend, as you should never expose your `api_secret` in client-side code.

**Required parameters for authenticated requests**:

* `file` - The file to upload. Can be the actual data (byte array buffer), the Data URI (Base64 encoded), a remote FTP, HTTP or HTTPS URL of an existing file, or a private storage bucket (S3 or Google Storage) URL of a whitelisted bucket. See [File source options](upload_parameters#required_file_parameter) for more details.
* `api_key` - The unique API Key of your Cloudinary product environment.
* `timestamp` - Unix time in seconds of the current time (e.g., 1315060076).
* `signature` - A signature of all request parameters including the 'timestamp' parameter but excluding the 'api_key', 'resource_type', 'cloud_name' and 'file' parameters, based on your product environment's API secret. The signature is valid for 1 hour.

Cloudinary's [backend SDKs](backend_sdks) wrap the [Upload API](image_upload_api_reference) and greatly simplify using the API methods, including automatically generating the authentication signature based on the product environment credentials provided in your SDK configuration. When using the SDKs to upload, the only parameter that's required is the `file` parameter: the `api_key`, `timestamp` and `signature` parameters are automatically added by the SDK.

There are also a large number of optional upload parameters available for [customizing your upload](upload_parameters), including naming, whether to apply manually specified or automatically generated tags and metadata, whether to apply incoming transformations or other AI-based analysis of the uploaded assets, and much more. See the [optional upload parameters](image_upload_api_reference#upload_optional_parameters) reference for the full list.

> **NOTE**: If you can't or don't want to use the SDKs, you can [use Cloudinary's REST API directly](upload_images#basic_uploading), but you will need to [manually generate the signature](authentication_signatures). See the [Client-side uploading](client_side_uploading) documentation for an example [code explorer to upload multiple files](client_side_uploading#sample_project_upload_multiple_files_using_a_form_signed) from the client-side while using a backend component to generate the signature.

The Cloudinary `upload` method performs an authenticated upload API call over HTTPS using the following syntax:
 
```multi
|ruby 
Cloudinary::Uploader.upload(file, options = {})
  
|php_2
$cloudinary->uploadApi()->upload($file, $options = []);

|python
cloudinary.uploader.upload(file, **options)

|nodejs
cloudinary.v2.uploader.upload(file, options).then(callback);
  
|java
cloudinary.uploader().upload(Object file, Map options);

|csharp
cloudinary.Upload(UploadParams params); 

|go
resp, err := cld.Upload.Upload(ctx, file, uploader.UploadParams{})

|android
MediaManager.get().upload(file).dispatch();

|swift
cloudinary.createUploader().signedUpload(url: file, params: params) 

|curl
https://api.cloudinary.com/v1_1/<cloud name>/<resource_type>/upload -X POST --data '<params>'

```

For example, to upload the `sample.jpg` file to the Cloudinary `demo` product environment:

```multi
|ruby 
Cloudinary::Uploader.upload("sample.jpg")
  
|php_2
$cloudinary->uploadApi()->upload("sample.jpg");
  
|python
cloudinary.uploader.upload("sample.jpg")

|nodejs
cloudinary.v2.uploader
.upload("sample.jpg")
.then(result=>console.log(result)); 
  
|java
cloudinary.uploader().upload("sample.jpg", ObjectUtils.emptyMap());

|csharp
var uploadParams = new ImageUploadParams(){
  File = new FileDescription(@"sample.jpg")};
var uploadResult = cloudinary.Upload(uploadParams);

|go
resp, err := cld.Upload.Upload(ctx, "sample.jpg", uploader.UploadParams{})

|android
MediaManager.get().upload("sample.jpg").dispatch();

|swift
let params = CLDUploadRequestParams()
var mySig = MyFunction(params)  // your own function that returns a signature generated on your backend
params.setSignature(CLDSignature(signature: mySig.signature, timestamp: mySig.timestamp))
let request = cloudinary.createUploader().signedUpload(
  url: "sample.jpg", params: params) 

|curl
curl https://api.cloudinary.com/v1_1/demo/image/upload -X POST --data 'file=sample.jpg&timestamp=173719931&api_key=436464676&signature=a781d61f86a6f818af'
```

#### Chunked asset upload

To support the upload of large files, the Cloudinary SDKs include a method which offers a degree of tolerance for network issues. The `upload_large` method uploads a large file to the cloud in chunks, and is required for any files that are larger than 100 MB. This is often relevant for video files, as they tend to have larger files sizes. 

> **TIP**: If you can't or don't want to use the SDKs, you can make use of the byte Content-Range entity-header HTTP specification to send the file in multiple calls with the ['upload' endpoint of the REST API](#basic_uploading). See the [Client-side uploading](client_side_uploading) documentation for an example [code explorer to upload large files in chunks](client_side_uploading#code_explorer_chunked_asset_upload_from_the_client_side) from the client-side.

By default, when using the `upload_large` method, files are uploaded as [raw files](#uploading_non_media_files_as_raw_files) if the `resource_type` parameter is not specified. For more details about the `resource_type` option, see [Asset types](#asset_types).

> **NOTE**: Any file larger than 20 GB also needs to be uploaded asynchronously by adding the `async` parameter set to `true`. If you need to upload very large files you can [contact support](https://support.cloudinary.com/hc/en-us/requests/new) to increase your upload limit up to 100 GB. You can see your current usage limits in your [Console Account Settings](https://console.cloudinary.com/settings/account).

For example, uploading a large video file named `my_large_video.mp4`:

```multi
|ruby 
Cloudinary::Uploader.upload_large("my_large_video.mp4", 
    resource_type: "video")

|php_2
// No uploadLarge method. The upload method automatically applies chunked uploading for large files.
$cloudinary->uploadApi()->upload("my_large_video.mp4",
  ["resource_type" => "video"]);     

|python
cloudinary.uploader.upload_large("my_large_video.mp4", 
  resource_type = "video")

|nodejs
cloudinary.v2.uploader
  .upload_large("my_large_video.mp4", { resource_type: "video" })
  .then(result => console.log(result))
  .catch(error => console.error(error));

|java
cloudinary.uploader().uploadLarge("my_large_video.mp4",
  ObjectUtils.asMap("resource_type", "video"));

|csharp
var uploadParams = new VideoUploadParams(){ // This class sets the resource type to Video
  File = new FileDescription(@"my_large_video.mp4")};
var uploadResult = cloudinary.UploadLarge(uploadParams);

|go
// Large files are automatically chunked using the default chunk size.
resp, err := cld.Upload.Upload(ctx, "my_large_video.mp4", uploader.UploadParams{
		ResourceType: "video"}) 

|android
MediaManager.get().upload("my_large_video.mp4")
  .option("resource_type", "video").dispatch();

|swift
let params = CLDUploadRequestParams()
  .setResourseType("video")
var mySig = MyFunction(params)  // your own function that returns a signature generated on your backend
params.setSignature(CLDSignature(signature: mySig.signature, timestamp: mySig.timestamp))
let request = cloudinary.createUploader().signedUploadLarge(
  url: "my_large_video.mp4", params: params)

|cli
cld uploader upload_large "my_large_video.mp4" resource_type="video"
```
  
By default, the chunk size is set to 20 MB but can be set to as low as 5 MB by using the `chunk_size` parameter. For example, uploading a large video file named `my_large_video.mp4` and setting chunk size to 6 MB:

```multi
|ruby  
Cloudinary::Uploader.upload_large("my_large_video.mp4",
  resource_type: "video", 
  chunk_size: 6_000_000)

|php_2
// No distinct uploadLarge method. The upload method automatically applies chunked uploading for large files.
$cloudinary->uploadApi()->upload("my_large_video.mp4", [
    "resource_type" => "video", 
    "chunk_size" => 6000000]);

|python
cloudinary.uploader.upload_large("my_large_video.mp4", 
  resource_type = "video", 
  chunk_size = 6000000)

|nodejs
cloudinary.v2.uploader
  .upload_large("my_large_video.mp4", { resource_type: "video", chunk_size: 6000000 })
  .then(result => console.log(result))
  .catch(error => console.error(error));


|java
cloudinary.uploader().uploadLarge("my_large_video.mp4",
  ObjectUtils.asMap(
    "resource_type", "video", 
    "chunk_size", 6000000));

|csharp
var uploadParams = new ImageUploadParams(){ // This class sets the resource type to Video
  File = new FileDescription(@"my_large_video.mp4")};
var uploadResult = cloudinary.UploadLarge(uploadParams, 6000000);

|go
var largeUploader, _ = uploader.New() 
largeUploader.Config.API.ChunkSize = 6000000

resp, err := cld.Upload.Upload(ctx, "my_large_video.mp4", uploader.UploadParams{
		ResourceType: "video"}) 

|android
MediaManager.get().getCloudinary().uploader().uploadLarge("my_large_video.mp4", options, 6000000);

|swift
let params = CLDUploadRequestParams()
  .setResourceType("video")
var mySig = MyFunction(params)  // your own function that returns a signature generated on your backend
params.setSignature(CLDSignature(signature: mySig.signature, timestamp: mySig.timestamp))
let request = cloudinary.createUploader().signedUploadLarge(
  url: "my_large_video.mp4", params: params, chunkSize: 6000000)

|cli
cld uploader upload_large "my_large_video.mp4" resource_type="video" chunk_size=6000000
```

> **NOTE**: There are multiple responses to a chunked upload: one after each chunk that only includes basic information plus the `done : false` parameter, and a full upload response that is returned after the final chunk is uploaded with `done: true` included in the response.

> **TIP**:
>
> The [Node.js SDK](node_image_and_video_upload#node_js_upload_methods) has several different methods for uploading files, including ones that take advantages of Node.js's **stream** functionality.

### Unauthenticated requests

Unauthenticated upload requests are an option for performing upload without the need to generate an authentication signature on your backend. However, for security reasons, not all upload parameters can be specified directly when performing unsigned upload calls.

Unsigned upload options are controlled by an [upload preset](upload_presets), so in order to use this feature you first need to enable unsigned uploading from the [Upload Presets](https://console.cloudinary.com/settings/upload/presets) page of the Console Settings. An upload preset is used to define which upload options will be applied to assets that are uploaded unsigned with that preset specified. You can edit the preset at any point in time (or create additional upload presets), to define the parameters that will be used for all assets that are uploaded unsigned from user browsers or mobile applications. For more information on upload presets, see the [upload preset](upload_presets) guide.

**Required parameters for unauthenticated requests**:

* `file` - The file to upload. Can be the actual data (byte array buffer), the Data URI (Base64 encoded), a remote FTP, HTTP or HTTPS URL of an existing file, or a private storage bucket (S3 or Google Storage) URL of a whitelisted bucket. See [File source options](upload_parameters#required_file_parameter) for more details.
* `upload_preset` - The name of an unsigned [upload preset](upload_presets) that you defined for [unsigned uploading](#unsigned_upload).

There are also a large number of optional upload parameters available for [customizing your upload](upload_parameters), including naming, whether to apply manually specified or automatically generated tags and metadata, whether to apply incoming transformations or other AI-based analysis of the uploaded assets, and much more. 
> **NOTE**:
>
> For security reasons, only [this restricted set](image_upload_api_reference#unsigned_upload_parameters) of parameters can be used in an **unsigned** upload request. All other parameters must be defined in the upload preset. If a supported parameter is included both in the upload call and in the upload preset, the upload preset value takes precedence. For more information, see [Unsigned upload parameters](image_upload_api_reference#unsigned_upload_parameters).
The Cloudinary backend SDKs also support unsigned upload methods as an option for performing [unauthenticated requests](#unauthenticated_requests) without the need to generate an authentication signature on your backend.

To perform an unsigned upload, call the `unsigned_upload` method of the Cloudinary SDKs while setting the `upload_preset` and `cloud_name` parameters. For example, to upload the `sample.jpg` file with the `unsigned_1` upload preset:

```multi
|ruby
Cloudinary::Uploader.unsigned_upload("sample.jpg", "unsigned_1")

|php_2
$cloudinary->uploadApi()->unsignedUpload("sample.jpg", "unsigned_1");

|python
cloudinary.uploader.unsigned_upload("sample.jpg", "unsigned_1")

|nodejs
cloudinary.v2.uploader
.unsigned_upload("sample.jpg", "unsigned_1")
.then(result=>console.log(result)); 
                           
|java
cloudinary.uploader().unsignedUpload("sample.jpg", "unsigned_1");

|csharp
var uploadParams = new ImageUploadParams(){
  File = new FileDescription(@"sample.jpg"),
  Unsigned = true,
  UploadPreset = "unsigned_1"};
var uploadResult = cloudinary.Upload(uploadParams);

|android
MediaManager.get().upload("sample.jpg")
  .unsigned("unsigned_1").dispatch();

|go
resp, err := cld.Upload.UnsignedUpload(ctx, "sample.jpg", "unsigned_1", uploader.UploadParams{
	Unsigned: api.Bool(true)})

|swift
let request = cloudinary.createUploader().upload(
  url: "sample.jpg", uploadPreset: "unsigned_1")

|curl
curl https://api.cloudinary.com/v1_1/demo/image/upload -X POST --data 'file=sample.jpg&upload_preset=unsigned_1'  

|cli
cld uploader unsigned_upload "sample.jpg" "unsigned_1"
```

> **TIP**: If you can't or don't want to use the SDKs, you can [use Cloudinary's REST API directly](upload_images#basic_uploading). See the [Client-side uploading](client_side_uploading) documentation for an example [code explorer to upload a file](client_side_uploading#code_explorer_upload_multiple_files_using_a_form_unsigned) from the client-side using a direct call to the REST API.

## Upload response

A successful upload API call returns a response that includes the HTTP and HTTPS URLs for accessing the uploaded file, as well as additional information regarding the uploaded asset. Among these are the assigned public ID and current version of the asset (used in the [Media Library](https://console.cloudinary.com/console/media_library/search), Admin API, and for building transformation and delivery URLs), the asset's dimensions, the file format and a signature for verifying the response. Depending on the optional parameters passed, the response might also include valuable analysis data such as detected faces, prominent colors, exif and other embedded metadata, quality/accessibility and other sophisticated media analysis data.

The exact keys returned in the response may vary depending on the parameters passed in your upload call. For details on these parameters and the response fields they influence, see the [Upload API parameters table](image_upload_api_reference#upload_optional_parameters).
> **INFO**: Cloudinary may add more fields to API responses and notifications in the future, so please ensure that your response parsing remains forward compatible and won't break as a result of unknown fields.

The following is an example of the JSON response returned:

```json
{
  "asset_id": "3515c6000a548515f1134043f9785c2f",
  "public_id": "gotjephlnz2jgiu20zni",
  "version": 1719307544,
  "version_id": "7d2cc533bee9ff39f7da7414b61fce7e",
  "signature": "d0b1009e3271a942836c25756ce3e04d205bf754",
  "width": 1920,
  "height": 1441,
  "format": "jpg",
  "resource_type": "image",
  "created_at": "2024-06-25T09:25:44Z",
  "tags": [],
  "pages": 1,
  "bytes": 896838,
  "type": "upload",
  "etag": "2a2df1d2d2c3b675521e866599273083",
  "placeholder": false,
  "url": "http://res.cloudinary.com/cld-docs/image/upload/v1719307544/gotjephlnz2jgiu20zni.jpg",
  "secure_url": "https://res.cloudinary.com/cld-docs/image/upload/v1719307544/gotjephlnz2jgiu20zni.jpg",
  "asset_folder": "",
  "display_name": "gotjephlnz2jgiu20zni",
  "original_filename": "sample",
  "api_key": "614335564976464"
}
```

> **NOTE**: Although the URLs returned in the response are given with the [version number](image_transformations#asset_versions), including the version in the delivery URL is optional.

### Error handling

Once the POST request is received and processed by Cloudinary, the Upload API returns the status of requests using one of the following HTTP status codes:

* 200 - OK. Successful.
* 400 - Bad request. Invalid request parameters.
* 401 - Authorization required.
* 403 - Not allowed.
* 404 - Not found.
* 420 - Rate limited.
* 500 - Internal error. Contact support. 

In the case of wrong usage of the API or an error, Cloudinary's response is returned with a non-OK (not 200) HTTP Status code and a body with the following JSON format:

```javascript
{ error: { message: "<< Error explanation here >>" } }
```

## Upload considerations

There are various ways to upload your resources to your Cloudinary account. Cloudinary supports making both [authenticated requests](#authenticated_requests) that require a signature generated on your backend, and [unauthenticated requests](#unauthenticated_requests) with a restricted set of supported parameters. 

The following table summarizes the main options to upload assets and some considerations to take into account for each of them:

{table:class=no-borders overview wide-lastcol-40} Option | Description | Considerations
---|---|---
[Cloudinary backend SDKs](#authenticated_requests)  | The Cloudinary backend SDKs wrap the upload API, including taking care of the upload itself, the signature authentication and the response verification. |  ✅ Significantly simplifies the upload code compared to directly calling the REST API ✅ Automatically generates an authentication signature and validates the response   ✅ Enables you to code in your chosen language   ✅  Provides built-in support for uploading large files with chunked uploading
[Upload widget](upload_widget)  | An interactive, feature-rich interface you can embed in your website or application to allow your users to upload assets directly to Cloudinary. | ✅  No need to develop an in-house interactive file upload solution  ✅  Simple to integrate ✅  Can be used for unauthenticated client-side uploads  ✅  Enables uploading directly from a variety of social media & stock photo accounts
['upload' endpoint of the REST API](#basic_uploading)  | The `upload` endpoint of the Cloudinary API supports making both [authenticated requests](#authenticated_requests) that require a signature be generated on your backend, and [unauthenticated requests](#unauthenticated_requests) with a restricted set of supported parameters. |  ✅  Can be used for unauthenticated client-side requests  ✅ Useful when coding in a language not covered by Cloudinary's SDKs💡 Requires manually coding the upload and validating the response💡 Requires a function on your backend to generate the signature for authenticated calls
[Direct upload from a browser](client_side_uploading#direct_uploading_from_the_browser_via_a_backend_sdk)  | The Cloudinary Backend SDKs can also be used to automatically add a file input field to your form that uploads files directly to Cloudinary,  bypassing your own servers.  |   ✅  Uploads directly to your account, bypassing your own servers 💡 Requires additional setup and configuration 💡 Requires the Cloudinary jQuery plugin 
[The Cloudinary CLI](cloudinary_cli)   | The Cloudinary CLI (Command Line Interface) enables you to interact with Cloudinary through the command line and provides additional features and helper commands. |   ✅ Simple to use ✅  Useful for quickly uploading assets without setting up a formal coding environment ✅  Useful for experimenting with upload parameters and behavior ✅ Upload-specific helper functions (e.g., sync) not directly provided via the other upload options
[Lazy migration](migration#lazy_migration_with_auto_upload) | Cloudinary's lazy migration with the auto-upload feature enables you to migrate files on demand from a remote location, where each asset is automatically uploaded to Cloudinary the first time the delivery URL for that asset is requested. |  ✅  Simple to implement  ✅ Only upload the assets you really need 💡 Not suitable if there's a deadline when the remote content will be unavailable
[Media Library](https://console.cloudinary.com/console/media_library/search)  | The Media Library in the Cloudinary Console lets you upload assets to your account using drag and drop or the built-in Upload Widget. |  ✅ Simple to use  ✅  Useful for quickly uploading assets without dealing with code ✅  Useful for experimenting with upload preset behavior 💡 Less suitable as a primary means of uploading assets compared to programmatic solutions
[Integrations](integrations)  | Cloudinary has developed built-in integrations with many leading eCommerce, CMS and PIM platforms. |  ✅  Enables platform users to upload to Cloudinary from directly within the platform UI 💡 Requires initial set up and configuration by a platform administrator 💡 Less suitable as a primary means of uploading assets compared to programmatic solutions
[Media Library widget](media_library_widget)  | The Media Library widget enables embedding all the Cloudinary Media Library UI capabilities, including upload, into another application's UI. | ✅ Useful for implementing your own Cloudinary integration 💡 Less suitable as a primary means of uploading assets at scale compared to programmatic solutions

> **TIP**:
>
> :title=Tips:

> * [MediaFlows](https://console.cloudinary.com/mediaflows), Cloudinary’s drag-and-drop workflow builder for image and video, offers the option to automate image upload with a low-code implementation. See MediaFlow’s documentation on media upload [here](mediaflows_block_reference#upload_media). 

> * Usage limits for uploading, transforming and delivering files depend on your Cloudinary [plan](https://cloudinary.com/pricing). For details, check the **Account** tab in your Cloudinary Console **Settings**.

> **See also**:
>
> * [Upload API Reference](image_upload_api_reference): Provides both REST and SDK syntax, parameter details, and examples for all methods of the Upload API.

> * [Upload Add-ons](cloudinary_add_ons): Many of Cloudinary's add-ons can be activated by adding a parameter in your upload call. These add-ons enable you to take advantage of special deep-learning, AI, and other analytical capabilities offered by Cloudinary as well as other vision and image processing partners. 

> * [Asset management](asset_management): Covers options for managing your uploaded assets programmatically, including various CRUD options, backups and version management, notifications and webhooks, and authentication and signature options.* [User-generated content guide](user_generated_content): Upload is a key component of allowing user-generated content to be displayed on your site. Learn about all the features you can take advantage of when handling user-generated content.

