//Console.Write("Enter your height in meters: ");
//double height = double.Parse(Console.ReadLine());

//Console.Write("Enter your weight in kilograms: ");
//double weight = double.Parse(Console.ReadLine());

//double bmi = weight / (height * height);
//Console.WriteLine("Your BMI is: " + bmi);
Console.Write("Enter your score: ");
int score = int.Parse(Console.ReadLine() ?? "0");
if (score > 100 || score < 0)
{
    Console.WriteLine("Invalid score. Please enter a score between 0 and 100.");
}
else if (score >= 90)
{
    Console.WriteLine("Your grade is: A");
}
else if (score >= 80)
{
    Console.WriteLine("Your grade is: B");
}
else if (score >= 70)
{
    Console.WriteLine("Your grade is: C");
}
else if (score >= 60)
{
    Console.WriteLine("Your grade is: D");
}
else
{
    Console.WriteLine("Your grade is: F");
}